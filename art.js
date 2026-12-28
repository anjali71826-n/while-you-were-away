// The agents' pictures, drawn on a 12 by 12 grid. A letter is a colour and a dot is empty.
const INK = { k: '#1b1c22', w: '#ffffff', o: '#f0883a', y: '#f7c948', r: '#e4574f', g: '#4c9f57', b: '#3c8fe0', p: '#c58be0', n: '#8a5a3b', s: '#c9ced8' };
const ART = {
  story: ['#fde6cf', '............ .o......o... .oo....oo... .oooooooo... .okooooko... .oowwwwoo... ..owkkwo.... ...owwo..... ..oooooo..oo .oowwwwoooow .oowwwwooow. ..oo..oo....'],
  weather: ['#d8ecff', '.....r...... ....rrr..... ...rrryy.... ..rrryyyy... .rrryyyyyy.. ..bbbyyyy... ...bbbyy.... ....bbb..... .....b...... .....s...... ....s....... .....s......'],
  spanish: ['#dcf3dd', '....ggg..... ...ggggg.... ..ggkggyy... ..ggggyyy... ..ggggg..... ..grrgggg... .ggrrrggg... .ggrrrgggb.. ..ggggggbb.. ....y.y..bb. .nnnnnnnn... ............'],
  dinner: ['#ffe9b8', '............ ...s..s..... ..s..s...... ...s..s..... ............ .yygygyyg... kkkkkkkkkk.. kssssssskkkk kkkkkkkkkk.. .kkkkkkkk... ............ ............'],
  tip: ['#efe2fa', '.........rr. ........rrrr .......ssrr. ......yyss.. .....yyyy... ....yyyy.... ...yyyy..... ..nyyy...... ..nny....... .kn......... .k.......... kkkkkk......'],
  own: ['#dfe6ee', '.....k...... ....kkk..... .....k...... ..ssssssss.. ..swwwwwws.. ..swkwwkws.. ..swwwwwws.. ..swkkkkws.. ..ssssssss.. ....s..s.... ..bbbbbbbb.. ..b......b..'],
};

export function picture(id) {
  const [ground, rows] = ART[id] ?? ART.own;
  const cells = rows.split(' ').flatMap((row, y) => [...row].map((letter, x) => (
    INK[letter] ? `<rect x="${x + 2}" y="${y + 2}" width="1.02" height="1.02" fill="${INK[letter]}"/>` : '')));
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16" shape-rendering="crispEdges"><rect width="16" height="16" fill="${ground}"/>${cells.join('')}</svg>`;
  return `data:image/svg+xml,${encodeURIComponent(svg)}`;
}
