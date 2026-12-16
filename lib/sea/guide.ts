import type { Creature } from "./hit";

/** Everyone who lives here: a name, and one true thing about them. Biggest first. */
export const GUIDE: Record<Creature, { name: string; fact: string }> = {
  dolphin: { name: "Bottlenose dolphin", fact: "Each one has its own signature whistle, a bit like a name." },
  shark: { name: "Reef shark", fact: "It senses the tiny electric fields other animals give off." },
  ray: { name: "Eagle ray", fact: "It flies with its fins and digs in the sand for clams." },
  turtle: { name: "Sea turtle", fact: "Many females return to nest on the beach where they hatched." },
  octopus: { name: "Octopus", fact: "It has three hearts and blue blood." },
  jelly: { name: "Jellyfish", fact: "It has no brain, no heart and no bones." },
  lion: { name: "Lionfish", fact: "Those lovely fins hide venomous spines." },
  puffer: { name: "Pufferfish", fact: "It gulps water to swell up when it feels threatened." },
  parrot: { name: "Parrotfish", fact: "It bites coral and leaves sand behind." },
  angel: { name: "Angelfish", fact: "Some change their colours completely as they grow up." },
  butterfly: { name: "Butterflyfish", fact: "They are often seen swimming in pairs." },
  tang: { name: "Blue tang", fact: "It keeps a sharp spine on each side of its tail." },
  yellowtang: { name: "Yellow tang", fact: "It grazes on algae, which helps keep the coral clear." },
  clown: { name: "Clownfish", fact: "Every one starts life as a male." },
  anthias: { name: "Anthias", fact: "When the lead male is gone, a female can change sex and take over." },
  clam: { name: "Giant clam", fact: "It gets much of its food from algae living in its colourful mantle." },
  eels: { name: "Garden eels", fact: "They live in burrows and sway together to catch drifting food." },
  seahorse: { name: "Seahorse", fact: "The father carries the babies." },
  crab: { name: "Crab", fact: "It outgrows its shell and has to climb out of it." },
  starfish: { name: "Starfish", fact: "It can grow back a lost arm." },
};
