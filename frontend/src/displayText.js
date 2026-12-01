export function displayText(value) {
  return String(value ?? '').replace(/\bnigg(?:a|as|az|er|ers)\b/gi, 'N****')
}
