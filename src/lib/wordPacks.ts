import { pick, type Secret } from "./game.ts";
import type { T } from "./i18n.ts";
import { MORE_TOPICS } from "./topics.ts";
import { EXTRA_WORDS, NEW_TOPICS } from "./vocab.ts";

const BASE_TOPICS: { id: string; icon: string; name: T; words: T[] }[] = [
  {
    id: "food", icon: "Pizza",
    name: { en: "Food", fr: "Nourriture", de: "Essen" },
    words: [
      { en: "Pizza", fr: "Pizza", de: "Pizza" },
      { en: "Chocolate", fr: "Chocolat", de: "Schokolade" },
      { en: "Cheese", fr: "Fromage", de: "Käse" },
      { en: "Banana", fr: "Banane", de: "Banane" },
      { en: "Sushi", fr: "Sushi", de: "Sushi" },
      { en: "Pancake", fr: "Crêpe", de: "Pfannkuchen" },
      { en: "Popcorn", fr: "Pop-corn", de: "Popcorn" },
      { en: "Fondue", fr: "Fondue", de: "Fondue" },
      { en: "Ice cream", fr: "Glace", de: "Glace" },
      { en: "Croissant", fr: "Croissant", de: "Gipfeli" },
    ],
  },
  {
    id: "places", icon: "Umbrella",
    name: { en: "Places", fr: "Lieux", de: "Orte" },
    words: [
      { en: "Beach", fr: "Plage", de: "Strand" },
      { en: "Hospital", fr: "Hôpital", de: "Spital" },
      { en: "Airport", fr: "Aéroport", de: "Flughafen" },
      { en: "School", fr: "École", de: "Schule" },
      { en: "Cinema", fr: "Cinéma", de: "Kino" },
      { en: "Library", fr: "Bibliothèque", de: "Bibliothek" },
      { en: "Zoo", fr: "Zoo", de: "Zoo" },
      { en: "Supermarket", fr: "Supermarché", de: "Supermarkt" },
      { en: "Castle", fr: "Château", de: "Schloss" },
      { en: "Ski resort", fr: "Station de ski", de: "Skigebiet" },
    ],
  },
  {
    id: "animals", icon: "PawPrint",
    name: { en: "Animals", fr: "Animaux", de: "Tiere" },
    words: [
      { en: "Lion", fr: "Lion", de: "Löwe" },
      { en: "Penguin", fr: "Pingouin", de: "Pinguin" },
      { en: "Elephant", fr: "Éléphant", de: "Elefant" },
      { en: "Shark", fr: "Requin", de: "Hai" },
      { en: "Cow", fr: "Vache", de: "Kuh" },
      { en: "Owl", fr: "Hibou", de: "Eule" },
      { en: "Snake", fr: "Serpent", de: "Schlange" },
      { en: "Kangaroo", fr: "Kangourou", de: "Känguru" },
      { en: "Dolphin", fr: "Dauphin", de: "Delfin" },
      { en: "Squirrel", fr: "Écureuil", de: "Eichhörnchen" },
    ],
  },
  {
    id: "objects", icon: "Flashlight",
    name: { en: "Objects", fr: "Objets", de: "Gegenstände" },
    words: [
      { en: "Umbrella", fr: "Parapluie", de: "Regenschirm" },
      { en: "Toothbrush", fr: "Brosse à dents", de: "Zahnbürste" },
      { en: "Mirror", fr: "Miroir", de: "Spiegel" },
      { en: "Candle", fr: "Bougie", de: "Kerze" },
      { en: "Guitar", fr: "Guitare", de: "Gitarre" },
      { en: "Backpack", fr: "Sac à dos", de: "Rucksack" },
      { en: "Clock", fr: "Horloge", de: "Uhr" },
      { en: "Ladder", fr: "Échelle", de: "Leiter" },
      { en: "Pillow", fr: "Oreiller", de: "Kissen" },
      { en: "Scissors", fr: "Ciseaux", de: "Schere" },
    ],
  },
  {
    id: "jobs", icon: "Briefcase",
    name: { en: "Jobs", fr: "Métiers", de: "Berufe" },
    words: [
      { en: "Astronaut", fr: "Astronaute", de: "Astronaut" },
      { en: "Chef", fr: "Cuisinier", de: "Koch" },
      { en: "Firefighter", fr: "Pompier", de: "Feuerwehrmann" },
      { en: "Dentist", fr: "Dentiste", de: "Zahnarzt" },
      { en: "Pilot", fr: "Pilote", de: "Pilot" },
      { en: "Teacher", fr: "Professeur", de: "Lehrer" },
      { en: "Farmer", fr: "Agriculteur", de: "Bauer" },
      { en: "Magician", fr: "Magicien", de: "Zauberer" },
      { en: "Detective", fr: "Détective", de: "Detektiv" },
      { en: "Hairdresser", fr: "Coiffeur", de: "Coiffeur" },
    ],
  },
  {
    id: "sports", icon: "Trophy",
    name: { en: "Sports", fr: "Sports", de: "Sport" },
    words: [
      { en: "Football", fr: "Football", de: "Fussball" },
      { en: "Tennis", fr: "Tennis", de: "Tennis" },
      { en: "Skiing", fr: "Ski", de: "Skifahren" },
      { en: "Swimming", fr: "Natation", de: "Schwimmen" },
      { en: "Cycling", fr: "Cyclisme", de: "Velofahren" },
      { en: "Ice hockey", fr: "Hockey sur glace", de: "Eishockey" },
      { en: "Climbing", fr: "Escalade", de: "Klettern" },
      { en: "Yoga", fr: "Yoga", de: "Yoga" },
      { en: "Golf", fr: "Golf", de: "Golf" },
      { en: "Boxing", fr: "Boxe", de: "Boxen" },
    ],
  },
  {
    id: "movies", icon: "Clapperboard",
    name: { en: "Movies & TV", fr: "Films & séries", de: "Filme & Serien" },
    words: [
      { en: "Harry Potter", fr: "Harry Potter", de: "Harry Potter" },
      { en: "Star Wars", fr: "Star Wars", de: "Star Wars" },
      { en: "The Lion King", fr: "Le Roi Lion", de: "Der König der Löwen" },
      { en: "Frozen", fr: "La Reine des neiges", de: "Die Eiskönigin" },
      { en: "Titanic", fr: "Titanic", de: "Titanic" },
      { en: "Shrek", fr: "Shrek", de: "Shrek" },
      { en: "Batman", fr: "Batman", de: "Batman" },
      { en: "Jurassic Park", fr: "Jurassic Park", de: "Jurassic Park" },
      { en: "The Simpsons", fr: "Les Simpson", de: "Die Simpsons" },
      { en: "Toy Story", fr: "Toy Story", de: "Toy Story" },
    ],
  },
  {
    id: "travel", icon: "Plane",
    name: { en: "Travel", fr: "Voyages", de: "Reisen" },
    words: [
      { en: "Passport", fr: "Passeport", de: "Pass" },
      { en: "Suitcase", fr: "Valise", de: "Koffer" },
      { en: "Postcard", fr: "Carte postale", de: "Postkarte" },
      { en: "Hotel", fr: "Hôtel", de: "Hotel" },
      { en: "Campsite", fr: "Terrain de camping", de: "Campingplatz" },
      { en: "Cruise", fr: "Croisière", de: "Kreuzfahrt" },
      { en: "Road trip", fr: "Road trip", de: "Roadtrip" },
      { en: "Train", fr: "Train", de: "Zug" },
      { en: "Sunscreen", fr: "Crème solaire", de: "Sonnencreme" },
      { en: "Souvenir", fr: "Souvenir", de: "Souvenir" },
    ],
  },
];

// extra words are appended, so existing "topic:index" keys (used-word tracking) stay stable
export const CATEGORIES = [
  ...[...BASE_TOPICS, ...MORE_TOPICS].map((c) => ({ ...c, words: [...c.words, ...(EXTRA_WORDS[c.id] ?? [])] })),
  ...NEW_TOPICS,
];

/** Random pack word from the chosen topics, skipping keys in `used`; when every word was used, starts over. */
export function packSecret(cats: string[], used: Set<string>): Secret {
  const all = CATEGORIES.filter((c) => cats.includes(c.id)).flatMap((c) =>
    c.words.map((word, i) => {
      const clue = c.name; // the topic is the imposter's clue
      return { word, clue, authors: [], key: `${c.id}:${i}` };
    }),
  );
  const fresh = all.filter((s) => !used.has(s.key));
  const pool = fresh.length ? fresh : all;
  return pool[pick(pool.length)];
}
