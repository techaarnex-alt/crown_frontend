// A report item is optional either when its booked parameter snapshot says so,
// or when its approved result configuration explicitly disables requirement.
export function isResultRequired(test) {
  return test?.optional !== true && test?.resultConfig?.required !== false;
}
