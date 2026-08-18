export const toPaise = (rupees: number): number => Math.round(rupees * 100);
export const toRupees = (paise: number): number => Math.round(paise) / 100;
export const roundPaise = (paise: number): number => Math.round(paise);
export function formatINR(paise: number): string {
  const rupees = Math.round(paise) / 100;
  const sign = rupees < 0 ? "-" : "";
  const [whole, frac] = Math.abs(rupees).toFixed(2).split(".");
  // Indian grouping: last 3 digits, then pairs.
  let last3 = whole.slice(-3);
  let rest = whole.slice(0, -3);
  if (rest) {
    rest = rest.replace(/\B(?=(\d{2})+(?!\d))/g, ",");
    last3 = "," + last3;
  }
  const grouped = rest + last3;
  return `${sign}${grouped}.${frac}`;
}
