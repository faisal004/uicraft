import type { City } from "../kit";
import { W, birds, lanes, boat, water, skyline } from "../kit";

export const paris: City = {
  name: "Paris",
  short: "Paris",
  zone: "Europe/Paris",
  pieces: [skyline("paris", 300, 28)],
  ground(p) {
    water(p, 0, "#8faeaf", "#719097", 17);
    boat(p, W - lanes(p.l.t, 0.007, 260, 90), 8, -1, "#f3f1ea", 32);
  },
  air(p) {
    birds(p, "#657280", 90, 3, 0.012, 3);
  },
};
