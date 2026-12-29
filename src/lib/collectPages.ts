/** Para selectores e historiales existentes que necesitan la colección completa. */
export async function collectPages<T>(load: (page: number) => Promise<{ data: T[]; last_page: number }>): Promise<T[]> {
  const first = await load(1);
  const rows = [...first.data];
  for (let page = 2; page <= first.last_page; page++) {
    const next = await load(page);
    rows.push(...next.data);
  }
  return rows;
}
