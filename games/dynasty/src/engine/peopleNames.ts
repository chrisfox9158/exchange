// Names for jockeys and trainers. Each draws a first and a last name from the same corner of the
// backstretch, so they sound like people, and a few go by initials or a nickname. All invented.
import { pick, roll, type Dice } from './dice';

export type Role = 'jockey' | 'trainer';
/** Fits a phone row beside a letter and a price. */
export const LONGEST_PERSON = 20;

interface Corner {
  first: string[];
  last: string[];
  /** How often each trade draws from here. */
  share: Record<Role, number>;
}
const CORNERS: Corner[] = [
  // Kentucky, Tennessee and the small tracks
  {
    share: { jockey: 0.3, trainer: 0.48 },
    first: ['Dale', 'Wade', 'Loretta', 'Clay', 'Darlene', 'Travis', 'Jolene', 'Russell', 'Peggy', 'Curtis', 'Norma', 'Lyle', 'Wanda', 'Glenn', 'Bobbie', 'Floyd', 'June', 'Vernon', 'Tammy', 'Virgil', 'Opal', 'Hoyt', 'Maxine', 'Roy', 'Connie', 'Walt', 'Odessa', 'Emmett', 'Harlan', 'Estelle'],
    last: ['Pruitt', 'Buckner', 'Sorrell', 'Crane', 'Tackett', 'Lovelace', 'Hargis', 'Stamper', 'Whitlow', 'Combs', 'Purcell', 'Ledford', 'Maddox', 'Spivey', 'Tolliver', 'Creech', 'Yancey', 'Goforth', 'Blevins', 'Rucker', 'Hensley', 'Satterfield', 'Pickett', 'Dunaway', 'Lawson', 'Moody', 'Caudill', 'Barlow'],
  },
  // Riders and horsemen from Mexico, Panama, Puerto Rico and Venezuela
  {
    share: { jockey: 0.34, trainer: 0.16 },
    first: ['Luis', 'Rafael', 'Marisol', 'Hector', 'Ernesto', 'Paloma', 'Ramiro', 'Tito', 'Inez', 'Arturo', 'Ruben', 'Lourdes', 'Gustavo', 'Nestor', 'Alma', 'Efrain', 'Chano', 'Beatriz', 'Osvaldo', 'Reina', 'Fermin', 'Delia'],
    last: ['Arriaga', 'Montoya', 'Bustamante', 'Villalobos', 'Quintero', 'Zamora', 'Pacheco', 'Olivares', 'Barrientos', 'Cisneros', 'Fuentes', 'Galindo', 'Moncada', 'Renteria', 'Sepulveda', 'Tejada', 'Urbina', 'Carrillo', 'Escobedo', 'Landeros'],
  },
  // Ireland and England
  {
    share: { jockey: 0.14, trainer: 0.12 },
    first: ['Colm', 'Declan', 'Siobhan', 'Fergus', 'Nuala', 'Rory', 'Aidan', 'Bridget', 'Padraig', 'Maeve', 'Clive', 'Nigel', 'Hazel', 'Eamon', 'Orla', 'Alastair'],
    last: ['Devery', 'Culhane', 'Hanratty', 'Mulvey', 'Tierney', 'Scanlon', 'Breslin', 'Quilty', 'Lavelle', 'Garrity', 'Pettibone', 'Thwaite', 'Ashcombe', 'Loughran', 'Keane', 'Fennelly'],
  },
  // Louisiana
  {
    share: { jockey: 0.12, trainer: 0.09 },
    first: ['Remy', 'Etienne', 'Claudette', 'Alcide', 'Yvonne', 'Marcel', 'Celeste', 'Antoine', 'Odile', 'Lucien', 'Simone', 'Gaston'],
    last: ['Thibodeaux', 'Fontenot', 'Robichaux', 'Arceneaux', 'Babineaux', 'Guillory', 'Landry', 'Doucet', 'Breaux', 'Trahan', 'Melancon', 'Batiste'],
  },
  // New York and New Jersey
  {
    share: { jockey: 0.1, trainer: 0.15 },
    first: ['Vinnie', 'Sal', 'Rosemarie', 'Dominic', 'Gina', 'Artie', 'Irving', 'Carmine', 'Theresa', 'Moe', 'Estelle', 'Sid', 'Frankie', 'Dolores', 'Stan', 'Lou'],
    last: ['Marchetti', 'Bellucci', 'Kowalczyk', 'Rosen', 'DiSalvo', 'Pagano', 'Wexler', 'Novak', 'Lombardo', 'Finkel', 'Caruso', 'Szymanski', 'Tedesco', 'Gorman', 'Adler', 'Maresca'],
  },
];
const LETTERS = ['T. J.', 'R. C.', 'J. D.', 'A. W.', 'C. B.', 'W. T.', 'E. J.', 'L. M.'];
const NICK: Record<Role, string[]> = {
  jockey: ['Boots', 'Pee Wee', 'Slim', 'Peanut', 'Sparky', 'Ace', 'Cricket', 'Half Pint', 'Whip'],
  trainer: ['Doc', 'Colonel', 'Sarge', 'Preacher', 'Red', 'Pops', 'Coach', 'Deacon', 'Tex'],
};
/** Real people of the turf that the lists could spell by chance. */
const REAL = new Set(['Eddie Arcaro', 'Pat Day', 'Julie Krone', 'Aidan Keane', 'Declan Carroll', 'Rafael Quintero', 'Luis Quintero', 'Kevin Landry', 'Roy Lawson', 'Hector Pacheco']);

/** A name nobody in `taken` has. No two people share a last name either, so a surname is enough on the TV,
 *  and first names repeat only once the lists run short. */
export function newPersonName(d: Dice, taken: Set<string>, role: Role): string {
  const surnames = new Set([...taken].map(lastName)), firsts = new Set([...taken].map((n) => n.slice(0, -lastName(n).length)));
  for (let tries = 0; ; tries++) {
    let x = roll(d);
    const corner = CORNERS.find((c) => (x -= c.share[role]) < 0) ?? CORNERS[0]!;
    const last = pick(d, corner.last), how = roll(d);
    const first = how < 0.1 ? pick(d, LETTERS) : how < 0.18 ? pick(d, NICK[role]) : pick(d, corner.first);
    const name = `${first} ${last}`;
    if (name.length > LONGEST_PERSON || REAL.has(name) || taken.has(name)) continue;
    if ((!surnames.has(last) && !firsts.has(`${first} `)) || tries > 80 || (tries > 40 && !surnames.has(last))) return name;
  }
}
/** First names of the women on the lists, so nobody's portrait argues with their name. */
export const WOMEN = new Set(['Loretta', 'Darlene', 'Jolene', 'Peggy', 'Norma', 'Wanda', 'Bobbie', 'June', 'Tammy', 'Opal', 'Maxine', 'Connie', 'Odessa', 'Estelle', 'Marisol', 'Paloma', 'Inez', 'Lourdes', 'Alma', 'Beatriz', 'Reina', 'Delia', 'Siobhan', 'Nuala', 'Bridget', 'Maeve', 'Hazel', 'Orla', 'Claudette', 'Yvonne', 'Celeste', 'Odile', 'Simone', 'Rosemarie', 'Gina', 'Theresa', 'Dolores']);
export const lastName = (name: string) => name.replace(/^([A-Z]\. )+|^(Pee Wee|Half Pint) |^\S+ /, '');
