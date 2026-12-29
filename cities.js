// The places a clock can show, on the models with a clock for each of several: their hours ahead of London in winter. The list is this
// simulator's own, because Apple's was not found.
export const CITIES = {
  Africa: [['Cairo', 2], ['Cape Town', 2], ['Casablanca', 0], ['Lagos', 1], ['Nairobi', 3]],
  Asia: [['Bangkok', 7], ['Beijing', 8], ['Delhi', 5.5], ['Dubai', 4], ['Hong Kong', 8], ['Jerusalem', 2], ['Seoul', 9], ['Singapore', 8], ['Tokyo', 9]],
  Europe: [['Athens', 2], ['Berlin', 1], ['Dublin', 0], ['Helsinki', 2], ['Lisbon', 0], ['London', 0], ['Madrid', 1], ['Moscow', 3], ['Paris', 1], ['Rome', 1], ['Stockholm', 1]],
  'North America': [['Anchorage', -9], ['Chicago', -6], ['Denver', -7], ['Halifax', -4], ['Honolulu', -10], ['Los Angeles', -8], ['Mexico City', -6], ['New York', -5], ['Toronto', -5], ['Vancouver', -8]],
  Pacific: [['Adelaide', 9.5], ['Auckland', 12], ['Melbourne', 10], ['Perth', 8], ['Sydney', 10]],
  'South America': [['Buenos Aires', -3], ['Lima', -5], ['Santiago', -4], ['Sao Paulo', -3]],
};

export const clockFor = ([city, hours], isSummer = false) => ({ city, hours, isSummer, alarm: { on: false, minutes: 8 * 60, sound: 'Beep' } });

// The first clock keeps the computer's time. It carries the computer's city, or else one with the same time.
export function homeClock(now = new Date(), zone = Intl.DateTimeFormat().resolvedOptions().timeZone) {
  const hoursAt = (date) => -date.getTimezoneOffset() / 60;
  const winter = Math.min(...[0, 6].map((month) => hoursAt(new Date(now.getFullYear(), month, 1))));
  const name = zone.split('/').at(-1).replaceAll('_', ' ');
  const all = Object.values(CITIES).flat();
  const [city] = all.find(([place]) => place === name) ?? all.find(([, hours]) => hours === winter) ?? [name];
  return clockFor([city, winter], hoursAt(now) > winter);
}

// A date whose own hours and minutes are those that the clock shows.
export const timeOn = ({ hours, isSummer }, now) => new Date(now.getTime() + ((hours + isSummer) * 60 + now.getTimezoneOffset()) * 60000);
