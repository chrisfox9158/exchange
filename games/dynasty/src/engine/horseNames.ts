// Horse names. Mostly dry and believable, sometimes a joke, and families share a word.
// Real racing allows 18 characters, spaces included, and so does this. A filly never gets a gentleman's name.
import { pick, roll, type Dice } from './dice';
import type { Sex } from './life';

export const LONGEST = 18;

/** Good horses get short, plain names. */
const PLAIN = [
  'Iron Hymn', 'Harbor Tax', 'Second Sunday', 'Mister Vale', 'Dry County', 'Long Division', 'Marshal Law', 'Proper Notice', 'Quiet Majority', 'Courthouse Steps',
  'Sworn Statement', 'North Parish', 'Old Receipts', 'Cold Harbor Road', 'Tin Roof Sermon', 'Gentle Protest', 'Winter Wheat', 'Ledger Domain', 'Good Standing', 'Common Carrier',
  'Night Clerk', 'Standing Order', 'Water Rights', 'Public Record', 'Right of Way', 'Plain Dealing', 'Postmaster', 'Barrister', 'Undersheriff', 'Quartermaster',
  'Fairlead', 'Testimony', 'Almanac', 'Vestryman', 'Bellwether', 'Longshoreman', 'Trestle', 'Halyard', 'Cornerstone', 'Tollkeeper',
  'Paper Route', 'Hat in Hand', 'Kept Promise', 'Slow Burn', 'Small Hours', 'Last Orders', 'First Edition', 'House Rules', 'Closing Bell', 'Working Title',
  'Fine Print', 'Hard Frost', 'Early Bird Special', 'High Cotton', 'Low Country', 'Back Forty', 'Church Picnic', 'County Fair', 'Party Line', 'Night Train Home',
  'Evening Edition', 'Sunday Best', 'Family Bible', 'Front Porch', 'Company Town', 'Union Hall', 'Main Street', 'Pay Phone', 'Steamer Trunk', 'Porch Light',
  'Even Money', 'Due Process', 'Sound Advice', 'Tall Order', 'Clean Slate', 'Open Range', 'Old Growth', 'True North Star', 'Deep Water', 'Settled Law',
  'Best Intentions', 'Letter of Intent', 'Power of Attorney', 'Reasonable Doubt', 'Act of God', 'Rule of Thumb', 'Matter of Record', 'Point of Order', 'Leave of Absence', 'Man of Letters',
];
const FIRST = [
  'Quiet', 'Copper', 'Northern', 'Second', 'Plain', 'Border', 'Honest', 'Silver', 'Winter', 'River', 'County', 'Early', 'Distant', 'Velvet', 'Broken', 'Iron', 'Paper', 'Cedar',
  'Hollow', 'Gentle', 'Southern', 'Painted', 'Borrowed', 'Granite', 'Midnight', 'Amber', 'Solemn', 'Rolling', 'Western', 'Idle', 'Sober', 'Formal', 'Crooked', 'Sudden', 'Patient', 'Scarlet',
];
const LAST = [
  'Bargain', 'Harvest', 'Signal', 'Witness', 'Promise', 'Junction', 'Hour', 'Verdict', 'Weather', 'Creek', 'Anthem', 'Account', 'Parade', 'Summit', 'Ballad', 'Orchard', 'Steeple',
  'Telegram', 'Causeway', 'Tribute', 'Ferry', 'Garrison', 'Almanac', 'Crossing', 'Meadow', 'Argument', 'Sermon', 'Furlough', 'Mercy', 'Ransom', 'Chapel', 'Engine', 'Frontier', 'Pardon', 'Quarry', 'Waltz',
];
const WHO = ["Preacher's", "Widow's", "Sheriff's", "Butcher's", "Banker's", "Teacher's", "Sailor's", "Grandpa's", "Barber's", "Judge's", "Mayor's", "Miller's", "Drummer's", "Aunt Pearl's"];
const WHAT = ['Boots', 'Walk', 'Sale', 'Bluff', 'Lament', 'Holiday', 'Share', 'Shadow', 'Secret', 'Fiddle', 'Hat', 'Wager', 'Daughter', 'Alibi'];
const PLACE = ['Tulsa', 'Abilene', 'Duluth', 'Macon', 'Laramie', 'Toledo', 'Paducah', 'Amarillo', 'Biloxi', 'Yuma', 'Wichita', 'Savannah', 'Omaha', 'Natchez', 'Cheyenne', 'Saginaw'];
const THING = ['Ticket', 'Overcoat', 'Telegram', 'Local', 'Alibi', 'Handshake', 'Moonlight', 'Freight', 'Sunday', 'Gentleman', 'Serenade', 'Detour', 'Regular', 'Farewell', 'Songbird', 'Duchess'];

/** Names from the lists above that only suit one sex, and the words that make a pair suit only one. */
const HIS = new Set([
  'Mister Vale', 'Marshal Law', 'Undersheriff', 'Quartermaster', 'Vestryman', 'Longshoreman', 'Man of Letters', 'Barrister', 'Postmaster', 'Tollkeeper',
  'Gentleman', 'Dad Bod', 'Back Seat Romeo', 'Ex Wife Paid', 'Mywifethinksitsold', 'Hecantbeserious', 'Repo Man Cometh', 'Harder Than I Look', 'Lunch Break Lover', '@ and Sons',
]);
const HERS = new Set(['Daughter', 'Songbird', 'Duchess', 'She Said Maybe']);
/** Plain names for fillies and mares only. */
const LADIES = [
  'Church Soprano', 'Best Bonnet', 'Dowager', 'Night Nurse', 'Head Mistress', 'Madam Chairman', 'Sunday Hat', 'Leading Lady', 'Rummage Queen', 'Prairie Widow',
  'Miss Demeanor', 'Aunt Philippa', 'Ladies Auxiliary', 'Cotillion', 'Seamstress', 'Calamity June', 'Second Soprano', 'Her Own Money', 'Debutante Ball', 'Maid of the Mill',
  'Governess', 'Queen of Ruin', 'Lady of Leisure', 'Mother Superior', 'Belle of Dayton',
].filter((n) => n.length <= LONGEST);
const LADY_JOKES = ['Hers in the Split', 'Shes Not Yours', 'Mother in Law Suite', 'Alimony Annie', 'Hell Hath No Furry', 'Shewantsthebarn', 'Sheknowswhereyouat', 'Momsaidno'].filter((n) => n.length <= LONGEST);
/** Whether a name from any list suits this horse. */
export const suits = (name: string, sex: Sex) => {
  const not = sex === 'filly' ? HIS : HERS;
  return !not.has(name) && !not.has(name.split(' ').pop()!) && !(sex !== 'filly' && (LADIES.includes(name) || LADY_JOKES.includes(name)));
};

/** Cheap horses get the jokes, often with the spaces squeezed out. */
const JOKES = [
  'Askyourmother', 'Checksinthemail', 'Fourth Mortgage', 'Whose Idea Was It', 'Nobodyhomebutme', 'Ride Me Later', 'Harder Than I Look', 'Notinthewill', 'Mywifethinksitsold', 'Loan Officer',
  'Bounced Again', 'Ex Wife Paid', 'Gluefactorytour', 'Tax Writeoff', 'Itwasonsale', 'Donttellthebank', 'Runs When Chased', 'Slightly Used', 'Some Assembly', 'Batteries Extra',
  'Sorry About That', 'Which Way Is It', 'Leftmywallet', 'Close Enough', 'No Refunds', 'Final Notice', 'Repo Man Cometh', 'Dad Bod', 'Gas Money', 'Beer Money',
  'Lunch Break Lover', 'Trust Me Honey', 'Better in Bed', 'Back Seat Romeo', 'Heavy Petting', 'Buns of Steel', 'She Said Maybe', 'Mount Me Gently', 'Quick Finish', 'Lasts Six Furlongs',
  'Hold My Drink', 'Watch This', 'Iknowashortcut', 'Itsaphase', 'Hecantbeserious', 'Plan C', 'Shouldabeenamule', 'Couldve Bought a Boat', 'Eats Like a Horse', 'Out to Pasture',
].filter((n) => n.length <= LONGEST);

/** Stallions known around the country as the game begins. Their foals carry the last word. */
export const SIRES: [name: string, word: string][] = [
  ['Old Meridian', 'Meridian'], ['Harbor Light', 'Harbor'], ['Tin Lantern', 'Lantern'], ['General Delivery', 'Delivery'], ['Cold Ledger', 'Ledger'], ['King of Tennessee', 'Tennessee'],
  ['Copper Kettle', 'Kettle'], ['Judge Halloran', 'Halloran'], ['Seven Bridges', 'Bridges'], ['Thunder Road Tom', 'Thunder'], ['Bourbon Vicar', 'Bourbon'], ['Glass Cannon', 'Cannon'],
  ['Atlantic Standard', 'Atlantic'], ['Mister Magnolia', 'Magnolia'], ['The Lamplighter', 'Lamplight'], ['Northern Quarter', 'Quarter'], ['Sugar Baron', 'Sugar'], ['Ransom Note', 'Ransom'],
  ['Silas Crow', 'Crow'], ['Velvet Hammer', 'Hammer'], ['Prairie Bishop', 'Bishop'], ['Dealer Takes Two', 'Dealer'], ['Hickory Wind', 'Hickory'], ['Blue Ridge Boy', 'Ridge'],
];
/** `@` is the family word. The first list suits anyone, then sons, daughters and jokes. */
const KIN = ['Past @', 'Second @', '@ Road', 'Quiet @', '@ Rules', 'Young @', '@ Again', 'Honest @', '@ County', 'Little @', 'More @', '@ and Sons', 'Winter @', '@ Bound', 'Half a @', 'Late @'];
const SONS = ["@'s Boy", 'Mister @', '@ Junior', 'Colonel @', 'Brother @'];
const DAUGHTERS = ["@'s Girl", 'Miss @', 'Lady @', '@ Rose', 'Sister @', '@ Belle'];
const KIN_JOKES = ['Notmy@', 'Allaboutthat@', 'Blame It on @', '@onabudget', 'Too Much @'];

export type Grade = 'cheap' | 'plain' | 'good' | 'star';
const JOKE: Record<Grade, number> = { cheap: 0.24, plain: 0.1, good: 0.03, star: 0 };

/** A name nobody in `taken` has. `word` is the sire's, and about a third of his foals carry it. */
export function newName(d: Dice, taken: Set<string>, sex: Sex = 'colt', grade: Grade = 'plain', word?: string): string {
  const squeeze = (form: string) => (form.includes(' ') || form.startsWith('@') ? form.replace('@', word!) : form.replace('@', word!.toLowerCase()));
  for (let tries = 0; ; tries++) {
    const joke = roll(d) < JOKE[grade];
    const kin = !!word && roll(d) < 0.33;
    const how = roll(d), lady = sex === 'filly' && roll(d) < 0.3;
    const form =
      kin ? pick(d, joke ? KIN_JOKES : how < 0.55 ? KIN : sex === 'filly' ? DAUGHTERS : SONS)
      : joke ? pick(d, lady ? LADY_JOKES : JOKES)
      : how < (grade === 'cheap' ? 0.2 : 0.42) ? pick(d, lady ? LADIES : PLAIN)
      : how < 0.72 ? `${pick(d, FIRST)} ${pick(d, LAST)}`
      : how < 0.87 ? `${pick(d, PLACE)} ${pick(d, THING)}`
      : `${pick(d, WHO)} ${pick(d, WHAT)}`;
    const name = kin ? squeeze(form) : form;
    if (!suits(form, sex) && tries <= 60) continue;
    if (name.length <= LONGEST && !taken.has(name)) return name;
    if (tries > 60) return `${name.slice(0, LONGEST - 4).trim()} ${pick(d, ['II', 'III', 'IV'])}`;
  }
}
