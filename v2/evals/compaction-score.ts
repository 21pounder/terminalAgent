export function section(name: string, max: number, answers: { id: string; correct: boolean }[]) {
  if (!answers.length) return { name, max, earned: null, items: [] };
  const points = max / answers.length;
  const items = answers.map(({ id, correct }) => ({ id, correct, earned: correct ? points : 0, max: points }));
  return { name, max, earned: points * items.filter(({ correct }) => correct).length, items };
}

export function scorecard(sections: ReturnType<typeof section>[], complete: boolean) {
  const max = sections.reduce((total, part) => total + part.max, 0);
  const earned = complete && sections.every((part) => part.earned !== null)
    ? Math.round(sections.reduce((total, part) => total + (part.earned ?? 0), 0) * 100) / 100 : null;
  return { rubric: "compaction-v1", earned, max, sections };
}
