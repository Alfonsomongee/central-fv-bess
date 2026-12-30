/** The row of each dot of a strip, so that no two cover each other: `xs` in order, each row `room` apart along x. */
export function stackDots(xs: readonly number[], room: number): number[] {
  const last: number[] = [];
  return xs.map((x) => {
    const free = last.findIndex((taken) => x - taken >= room);
    const row = free < 0 ? last.length : free;
    last[row] = x;
    return row;
  });
}
