import { readFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { hostname } from "node:os";
import path from "node:path";
export interface ProcessIdentity {
    host: string;
    boot: string;
    pid: number;
    start: string;
}
let boot: string | undefined;
let currentWindowsIdentity: ProcessIdentity | undefined;
const WINDOWS_BOOT_QUERY = "(Get-CimInstance Win32_OperatingSystem).LastBootUpTime.ToUniversalTime().Ticks";
function windowsIdentityQuery(script: string): string {
    const systemRoot = process.env.SystemRoot;
    if (!systemRoot || !path.isAbsolute(systemRoot))
        throw new Error("无法定位 Windows 系统目录以核实后台进程身份。");
    const powershell = path.join(systemRoot, "System32", "WindowsPowerShell", "v1.0", "powershell.exe");
    try {
        return execFileSync(powershell, ["-NoProfile", "-NonInteractive", "-Command", "$ErrorActionPreference = 'Stop'; " + script], {
            encoding: "utf8", windowsHide: true, timeout: 30_000,
        }).trim();
    }
    catch (error) {
        if ((error as NodeJS.ErrnoException).code === "ETIMEDOUT")
            throw new Error("Windows 进程身份核验超时（30 秒），无法安全打开会话。", { cause: error });
        throw error;
    }
}

function windowsProcessIdentity(pid: number): ProcessIdentity | null {
    if (pid === process.pid && currentWindowsIdentity)
        return { ...currentWindowsIdentity };
    const processQuery = `try { $p = Get-Process -Id ${pid} -ErrorAction Stop } catch {
        if ($_.FullyQualifiedErrorId -eq 'NoProcessFoundForGivenId,Microsoft.PowerShell.Commands.GetProcessCommand') { exit 0 }
        throw
    }
    $ticks = $p.StartTime.ToUniversalTime().Ticks
    # Match the microsecond precision of legacy CIM process timestamps.
    $ticks - ($ticks % 10)`;
    const query = boot ? processQuery : `${processQuery}\n${WINDOWS_BOOT_QUERY}`;
    const output = windowsIdentityQuery(query);
    if (!output)
        return null;
    const [start, queriedBoot] = output.split(/\r?\n/);
    const bootId = boot ?? queriedBoot;
    if (!start || !/^\d+$/.test(start) || !bootId || !/^\d+$/.test(bootId))
        throw new Error(`无法核实 Windows 进程 ${pid} 的启动身份。`);
    boot = bootId;
    const identity = { host: hostname(), boot, pid, start };
    if (pid === process.pid)
        currentWindowsIdentity = identity;
    return { ...identity };
}

function bootIdentity(): string {
    if (boot)
        return boot;
    if (process.platform === "linux")
        boot = readFileSync("/proc/sys/kernel/random/boot_id", "utf8").trim();
    else if (process.platform === "darwin")
        boot = execFileSync("/usr/sbin/sysctl", ["-n", "kern.boottime"], { encoding: "utf8" }).trim();
    else if (process.platform === "win32")
        boot = windowsIdentityQuery(WINDOWS_BOOT_QUERY);
    else
        throw new Error("当前平台无法核实后台进程身份。");
    if (!boot)
        throw new Error("无法核实系统启动身份。");
    return boot;
}
export function processIdentity(pid = process.pid): ProcessIdentity | null {
    if (!Number.isSafeInteger(pid) || pid <= 0)
        throw new Error("无法核实无效的进程 ID。");
    if (process.platform === "win32")
        return windowsProcessIdentity(pid);
    try {
        process.kill(pid, 0);
    }
    catch (e) {
        const code = (e as NodeJS.ErrnoException).code;
        if (code === "ESRCH")
            return null;
        // EPERM:进程存在但属于别的用户(如 pid 被复用),启动时间照样读得到,继续核实。
        if (code !== "EPERM")
            throw e;
    }
    let start: string;
    if (process.platform === "linux") {
        const stat = readFileSync(`/proc/${pid}/stat`, "utf8");
        start = stat.slice(stat.lastIndexOf(")") + 2).split(" ")[19]!;
    }
    else if (process.platform === "darwin") {
        start = execFileSync("/bin/ps", ["-p", String(pid), "-o", "lstart="], { encoding: "utf8" }).trim();
    }
    else
        throw new Error("当前平台无法核实后台进程身份。");
    if (!start)
        throw new Error(`无法核实进程 ${pid} 的启动身份。`);
    return { host: hostname(), boot: bootIdentity(), pid, start };
}
export function identityAlive(identity: ProcessIdentity): boolean {
    if (identity.host !== hostname())
        throw new Error("会话来自另一台机器，不能自动接管。");
    if (identity.boot !== bootIdentity())
        return false;
    const now = processIdentity(identity.pid);
    return !!now && now.start === identity.start;
}
