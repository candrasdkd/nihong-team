// Tingkat warna untuk peta ongkir.
/**
 * Tingkat warna 0..steps-1 untuk tiap harga: 0 = termurah. Harga yang sama
 * selalu mendapat warna yang sama, dan null (tarif tidak ada) tetap null.
 */
export function priceShadeLevels(prices: Array<number | null>, steps = 5): Array<number | null> {
  const distinct = [...new Set(prices.filter((price): price is number => price !== null))].sort((a, b) => a - b);
  if (distinct.length === 0) return prices.map(() => null);
  return prices.map((price) => {
    if (price === null) return null;
    if (distinct.length === 1) return 0;
    return Math.round((distinct.indexOf(price) / (distinct.length - 1)) * (steps - 1));
  });
}
