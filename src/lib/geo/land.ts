/**
 * Bangladesh land units, using the common national standard:
 *   1 decimal (shotangsho) = 435.6 sq ft  = 1/100 acre
 *   1 katha                = 720 sq ft
 *   1 bigha                = 20 katha = 14,400 sq ft  (≈ 33 decimal)
 * Some districts use a different bigha/katha; this is the widely used default.
 */
export const SQFT_PER_SQM = 10.763910417;
const SQM_PER_SQFT = 1 / SQFT_PER_SQM;

export const LAND_UNITS_SQM = {
  decimal: 435.6 * SQM_PER_SQFT, // ≈ 40.47 m²
  katha: 720 * SQM_PER_SQFT, // ≈ 66.89 m²
  bigha: 14_400 * SQM_PER_SQFT, // ≈ 1337.8 m²
  acre: 4046.8564224,
  hectare: 10_000,
} as const;

export type LandUnit = keyof typeof LAND_UNITS_SQM;

export function convertArea(sqm: number) {
  return {
    sqm,
    sqft: sqm * SQFT_PER_SQM,
    decimal: sqm / LAND_UNITS_SQM.decimal,
    katha: sqm / LAND_UNITS_SQM.katha,
    bigha: sqm / LAND_UNITS_SQM.bigha,
    acre: sqm / LAND_UNITS_SQM.acre,
    hectare: sqm / LAND_UNITS_SQM.hectare,
  };
}

/**
 * Splits an area into whole bigha, whole katha and remaining decimal —
 * the way people in Bangladesh usually say it ("২ বিঘা ৫ কাঠা").
 */
export function bighaKatha(sqm: number) {
  const totalKatha = sqm / LAND_UNITS_SQM.katha;
  const bigha = Math.floor(totalKatha / 20);
  const katha = totalKatha - bigha * 20;
  return { bigha, katha };
}
