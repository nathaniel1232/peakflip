// Where the activities take place. Every number was worked out on the real map in node (street side, house walls, height, water), nothing is typed by eye.
/** Places for taxi guests: name, address, middle of the lane at the kerb with the way the traffic goes (x, z, yaw), and where the guest stands (x, z). */
export const TAXI = [
  ['Kristiansand stasjon', 'Vestre Strandgate 41', -3022.6, -612.5, -0.39, -3025.1, -613.5], ['Kilden', 'Sjølystveien 2', -2470.7, 83.2, 0.22, -2473.3, 83.8], ['Aquarama', 'Tangen 8', -1933.8, -794.2, 0.92, -1935.4, -792.1], ['The hotel by the city beach', 'Østre Strandgate 74', -2059.6, -820.2, 2.33, -2057.8, -818.3],
  ['The old hotel', 'Rådhusgata 2', -2790.9, -459.5, -2.32, -2789.1, -461.4], ['The ice hall', 'Møllevannsveien 36', -3986.1, -694.4, -1.2, -3987.1, -696.8], ['Samsen', 'Vesterveien 2', -3445.4, -563.1, -1.72, -3445, -565.7], ['The police station', 'Vestre Strandgate 55', -3082, -722.7, 0.82, -3083.9, -720.7],
  ['The fire station', 'Klynga 50', -2367.6, -1702.7, -1.01, -2369, -1704.9], ['The university', 'Universitetsveien 46', -2340.6, -2610.5, -0.43, -2342.9, -2611.6], ['The brewery', 'Tollbodgata 9', -2699.3, -494, -0.74, -2701.3, -495.8], ['The climbing hall', 'Odderøyveien 40', -2395.5, 266.5, -3.06, -2392.9, 266.3],
  ['Amfi Vågsbygd', 'Kirsten Flagstads vei 32', -5146.7, 1666.6, 2.94, -5144.2, 1667.1], ['The cannon museum', 'Kroodden 101', -4160.2, 5375, 0.76, -4162.1, 5376.8], ['Randesund kirke', 'Kongshavnveien 54', 4599.8, 646.7, -0.05, 4597.2, 646.6], ['Justvik kirke', 'Grostølveien 4', -467.6, -6688, -2.05, -466.4, -6690.3],
  ['Kjevik airport', 'Kjevikveien 211', 1966.2, -7061.2, 2.56, 1968.4, -7059.8], ['Kringsjåhallen', 'Rosshaven 10', 4286.5, 1550, -2.06, 4287.8, 1547.7], ['Sørlandssenteret', 'Barstølveien 33', 5280.1, -4283.9, -2.07, 5281.4, -4286.3],
];
/** The Justvik bus: real stops on the right hand side of the road, from the school at Gimle home to Justvik, 6.8 km. */
export const BUS = [['Oddemarka', -1636.3, -2070, 3.07, -1633.6, -2069.8], ['Statsarkivet', -1481.9, -3063.3, 2.13, -1480.5, -3061.1], ['Kristins vei', -692.9, -3563.1, 2.41, -690.9, -3561.4], ['Fagerholt', -214.5, -4420, -2.52, -212.4, -4421.6], ['Gillsvannet', -431.6, -4816.1, 2.98, -429, -4815.6], ['Justvik båthavn', -278.5, -6312.1, 2.66, -276.2, -6310.9], ['Justvik', -320.8, -6531.8, -3.01, -318.2, -6532.1]];
/** Corners of the street race. The way between them comes from the street graph. */
export const RING = [[-2060, -835], [-2312, -567], [-2590, -262], [-2700, -365], [-2469, -730], [-2796, -1063], [-2558, -1309], [-2140, -988]];
/** The bicycle path behind Baneheia, out to its far end and back the same way. The small paths round the lakes are too steep and too narrow for a race. */
export const TRAIL = [[-2677, -1629], [-2876, -1822], [-3025, -1992], [-2876, -1822], [-2677, -1629]];
/** Lost buoys: where, and a word for Siv's hint. */
export const BUOYS = [
  ['Fiskebrygga', -2690, -125], ['Behind Kilden', -2609.9, 23.4], ['Odderøya, the south side', -2288.5, 884.2], ['Odderøya, the west side', -2416, 606.7], ['Christiansholm', -2205, -300], ['Bystranda', -1835, -585], ['Tangen', -1887.6, -868.5], ['Baneheia, the lakes', -3124.9, -1675.4], ['Ravnedalen', -3949.6, -1703], ['Lund, by the river', -2048.4, -1182.1],
  ['Gimlemoen', -2230, -2700], ["Klut's yard", -3991.7, 1792.5], ['Vågsbygd, the bay', -4588.7, 2308.8], ['Møvik fort', -4190, 5440], ['Flekkerøy harbour', -2217.7, 6596.8], ['Flekkerøy church', -2322.8, 7168.9], ['Hamresanden', 2307.8, -5641.3], ['Kongsgård', -300, -1880], ['Justvik harbour', -275.2, -6221.4], ['Randesund', 2794, 1465.5],
];
/** Stunt jumps: name, x, z of the lip, yaw of the jump, metres to reach. 60 m of run-up and 50 m to land, no house within 5 m, no street, no safe ground, nothing standing in the way (looked at in the running game). */
export const JUMPS = [['Extra time', -940, -1698, 3.14, 18], ['Kongsgård long jump', -98, -2076, 3.93, 16], ['Shopping trolley', 4922, -4094, 0.79, 16], ['Airport hop', 1952, -7124, 2.36, 16], ["Kåre's neighbour", -4124, 1646, 3.14, 16], ['Beach road', 2646, -5796, 0.39, 16], ['Hannevika', -4146, 132, 3.14, 16], ['Randesund flyer', 4228, 364, 4.32, 16], ['The Strai run', -6668, -5594, 4.32, 17], ['Justnes meadow', -24, -5858, 3.53, 16]];
/** Parcels: business, and the middle of the lane at the nearest kerb (x, z, yaw). */
export const PARCELS = [['skippertak', -2725.2, -910.1, 2.36], ['kalosje', -2780.1, -748, -0.78], ['fiskekroken', -2694.3, -835.2, -0.77], ['bolla', -2616.5, -1250.6, -0.78], ['hotel', -2738.3, -344.1, -0.77], ['kringla-grim', -5033.6, -1731.1, -2.78], ['glitter', -2711.5, -993.2, -2.37], ['albuen', -2511.6, -1026.6, -0.78], ['grevling', -2741.4, -411.2, -2.34]], DEPOT = [-4325.2, -1326.3, -1.55];
/** Fish by boat: moorings of vehicles/boat-moor.js and who is waiting there. */
export const FISH = [['Christiansholm', 0, 'the restaurant at the fort'], ['Bystranda', 1, 'the beach grill'], ['Odderøya', 1, 'an artist who only paints cod'], ['Kongsgård', 1, 'the nursing home, second floor'], ['Dønning', 1, 'Dagfinn, who should catch his own'], ['Vågsbygd', 1, 'a birthday with sixty guests']];
