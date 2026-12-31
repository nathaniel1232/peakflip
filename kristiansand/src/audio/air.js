// What is said on the radio between two songs. The voice is only a melody, these are the words: shown as text while the host talks.
/** Stations: name as shown, voice of the host [body, mood, speed], and how often it talks (0..1). */
export const STATION = {
  skjaergard: { name: 'Radio Skjærgård', host: ['f1', 'happy', 1.03], talk: 0.8 }, kvadratur: { name: 'Kvadratur FM', host: ['m1', 'happy', 1.02], talk: 0.6 }, nattferga: { name: 'Nattferga', host: ['f2', 'calm', 0.94], talk: 0.6 },
  sorlandet: { name: 'Sørlandssendinga', host: ['m3', 'calm', 0.98], talk: 1 }, kammer: { name: 'Kammerherren', host: ['f3', 'calm', 1.02], talk: 0.8 },
};
export const WORDS = {
  skjaergard: [
    'Water at Bystranda: nineteen degrees. Water at Hamresanden: they say twenty, but they would.',
    'Traffic: one goose on the bridge. It has been there since eight and it is not in a hurry.',
    'Bar Brottsjø has live music tonight. The singer has promised to stop at two.',
    'Dønning Båtutleie. A boat for an hour, a story for life. The deposit is not a joke.',
    'Gudruns Reker og Vafler. Two things that do not belong together, since 1968.',
    'A listener asks when summer ends. Please do not call us again.',
    'Lost: one inflatable flamingo, last seen heading for Denmark. The owner is not on it, we have checked.',
  ],
  kvadratur: [
    'You are in the grid. Every street is straight and so is the beat.',
    'Skippertak. New clothes for people who were never there.',
    'Tonight at Bar Brottsjø: two rooms, one toilet. Plan ahead.',
    'Kaffe Kalosje opens at seven. If you are still dancing then, turn left at the church.',
    'A car has been parked across the tram lines. We have no tram. Please think about that.',
    'Police ask who took the boat from the guest harbour. The boat asks the same.',
  ],
  nattferga: [
    'Nattferga has left the quay. If you are awake, you are on board.',
    'No wind on the fjord. One light on Odderøya, and nobody who will say whose it is.',
    'A thought for the night: every road in this town ends at the sea. Brake in time.',
    'To the man who is sitting in his car by the fish quay: it will not call back. Go home.',
    'Kiosk Kringla is open. The sausage has been turning since Tuesday. So have we.',
    'It is quiet on the E18. Leave it that way.',
  ],
  sorlandet: [
    'And that was three minutes of accordion. We are sorry to say that it was the short version.',
    'The sea report: calm, then less calm, then coffee.',
    'Harald in Justvik sends his regards to his neighbour, and asks for his ladder. It has been four years.',
    'Klut Bil og Båt. We do not ask where you have it from. We ask for it before five.',
    'Justvik plays at home on Sunday. Waffles from noon, football if there is time.',
    'Bakeriet Bolla has cinnamon buns until they are gone. They are gone.',
    'The mackerel is in the fjord. So is everybody with a rod. Mind your ears.',
    'Weather for the weekend: sun on Saturday, opinions on Sunday.',
  ],
  kammer: [
    'You are listening to Kammerherren. If the volume is too high, have someone turn it down.',
    'Grevling Eiendom. We sell the view. The house comes with it.',
    'Måkebanken reminds our dear customers that a small fortune starts with a large one.',
    'Gull og Glitter. For somebody you love, or for somebody who suspects.',
    'Hotel Skagerak Utsikt. The carpets are soft, and so is the staff, within reason.',
    'A gentleman has lost a cufflink at the marina, and shortly afterwards the yacht.',
  ],
};
/** Said when something happened in town: picked first, once. */
export const NEWS = {
  chase: ['Police chased a car through the Kvadraturen today. Right angles were not respected.', 'Sirens in town. If it is you they want, this would be a good moment to stop. Or to turn left.'],
  boat: ['A boat was borrowed today without a question. The owner has several questions.'], rain: ['It is raining. We tell you this so that you can feel seen.'], storm: ['Gale warning. Tie down your boat, your trampoline and your uncle.'], night: ['It is late. Good people are asleep. Hello.'],
};
