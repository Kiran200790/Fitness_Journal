export function bodyMetrics(
  heightCm?: number,
  weightKg?: number,
  waistCm?: number,
  bodyFat?: number,
) {
  const validHeight =
    heightCm !== undefined &&
    Number.isFinite(heightCm) &&
    heightCm >= 50 &&
    heightCm <= 250;
  const validWeight =
    weightKg !== undefined &&
    Number.isFinite(weightKg) &&
    weightKg >= 20 &&
    weightKg <= 650;
  const validWaist =
    waistCm !== undefined &&
    Number.isFinite(waistCm) &&
    waistCm >= 30 &&
    waistCm <= 300;
  const validFat =
    bodyFat !== undefined &&
    Number.isFinite(bodyFat) &&
    bodyFat >= 1 &&
    bodyFat <= 75;
  return {
    bmi:
      validHeight && validWeight ? weightKg / (heightCm / 100) ** 2 : undefined,
    waistToHeight: validHeight && validWaist ? waistCm / heightCm : undefined,
    bodyFat: validFat ? bodyFat : undefined,
  };
}
