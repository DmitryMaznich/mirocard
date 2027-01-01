import * as yacht from "./yacht.js";
import * as haul from "./haul.js";
import * as digger from "./digger.js";
import * as doublebus from "./doublebus.js";
import * as citytram from "./citytram.js";
import * as express from "./express.js";
import * as ambulance from "./ambulance.js";
import * as cyber from "./cyber.js";
import * as suv from "./suv.js";
import * as coupe from "./coupe.js";
import * as fire from "./fire.js";
import * as balloons from "./balloons.js";
import * as apples from "./apples.js";
import * as mushrooms from "./mushrooms.js";
import * as tulips from "./tulips.js";
import * as melon from "./melon.js";
import * as bug from "./bug.js";
import * as chick from "./chick.js";
import * as penguin from "./penguin.js";
import * as boat from "./boat.js";
import * as rocket from "./rocket.js";
import * as whale from "./whale.js";
import * as tractor from "./tractor.js";
import * as bee from "./bee.js";
import * as butterfly from "./butterfly.js";
import * as turtle from "./turtle.js";

const lessons = new Map(
  Object.entries({
    three_balloons: balloons,
    apples_caterpillar: apples,
    two_mushrooms: mushrooms,
    three_tulips: tulips,
    watermelon_slices: melon,
    ladybird_leaf: bug,
    chick_shell: chick,
    penguin_ice: penguin,
    boat_sun: boat,
    rocket_stars: rocket,
    whale_fountain: whale,
    tractor: tractor,
    red_sports_coupe: coupe,
    green_suv: suv,
    silver_cybertruck: cyber,
    ambulance: ambulance,
    fire_engine: fire,
    express,
    citytram,
    doublebus,
    digger,
    haul,
    yacht,
    bee_daisy: bee,
    butterfly_flowers: butterfly,
    turtle_flower: turtle,
  }),
);
export const pencilScene = (id) => lessons.get(id);
