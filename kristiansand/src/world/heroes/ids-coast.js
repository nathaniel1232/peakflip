// Houses of the map that the landmarks at the water build by hand (heroes/coast*.js): pack * 4096 + number in the pack.
const at = (pack, ...ids) => ids.map((i) => pack * 4096 + i);
export default [
  ...at(26, 3126, 3127, 3141, 3142), // Fiskebrygga
  ...at(34, 74, 73, 77), // Kilden, Kunstsilo
  ...at(26, 3076), // Christiansholm festning
  ...at(27, 1385), // Sparebanken Norge Arena
];
