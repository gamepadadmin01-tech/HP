// The picture prompts for the new Google Play pictures of GamepadOS 2.2.0 (2026-12-26). make-guide.mjs turns them into the guide.
//
// Method: the picture tool (ChatGPT with Astra) makes only the SCENE. Every phone or tablet screen in it is a flat green area.
// put_screens_in.py lays the real app screen in, then the headline is set on the empty space. So the app on the picture is
// always the real one, and the same scene works for all 20 languages.

export const ORANGE = '#FF5500', WHITE = '#F6EDE9', DARK = '#1A1210';

/** The rules that go into every prompt. dev = 'phone' | 'tablet'. */
export const rules = (dev) => `STYLE
Photorealistic studio product photograph, very sharp, everything in focus. One plain matte background in the colour named in the scene. One strong spotlight, crisp dark shadows. Few objects, large empty surfaces. Colours: bright orange (#FF5500), warm white (#F6EDE9), cream, tan, very dark brown (#1A1210) and greys. No other colours, except the green ${dev} screen.

THE ${dev.toUpperCase()}
Use exactly the ${dev} from the attached picture, but not its grey background: very slim, no brand, pale champagne metal frame, thin even black border, small rounded corners, no camera hole, no writing. We see its front straight on, flat to the camera, never turned to the side.

THE ${dev.toUpperCase()} SCREEN (most important)
The ${dev} screen is one flat, pure green area (#00FF00), completely empty, like a sheet of matte green paper. No reflection, no shading, no picture, no icon on it. It does not glow. All four corners of the screen are visible. Nothing lies on the screen or stands in front of it. Nothing else in the picture is green, and no green light falls on other things.

THE MONITOR
If the scene has a monitor: no brand, thin black frame. It shows only the invented game from the scene, without menus, scores or text. It is never green.

NEVER SHOW
Letters, numbers, words, logos, brand names, icons. People, faces, hands. Real games, known characters, real car models, controllers of known brands. Blue, purple, neon light, smoke, lens flare. A border, a collage, several pictures in one.`;

const CUT = {
  tall: 'If you can only make 2:3, keep everything important away from the outer 10% at the left and right, because that part gets cut off.',
  wide: 'If you can only make 3:2, keep everything important away from the outer 10% at the top and bottom, because that part gets cut off.',
};
export const shapeText = { tall: 'tall, 9:16', wide: 'wide, 16:9' };

/** One prompt that makes all 8 pictures of a set, one after the other. */
export function setPrompt(dev, scenes) {
  const d = dev, D = `${dev}s`;
  const check = dev === 'phone'
    ? 'the right number of phones, every phone screen flat green and empty with all four corners visible, no letters or logos anywhere, the headline space empty'
    : 'the right number of tablets, every tablet screen flat green and empty with all four corners visible, no letters or logos anywhere';
  const format = dev === 'phone'
    ? `Picture 1 is wide, 16:9. Pictures 2 to 8 are tall, 9:16. Use the largest size you can make. If you can only make 3:2 and 2:3, keep everything important away from the outer 10% (wide picture: top and bottom, tall picture: left and right), because that part gets cut off.`
    : `All pictures are wide, 16:9. Use the largest size you can make. ${CUT.wide}`;
  return `You are making 8 store pictures for my Android app, one after the other. The app turns a phone or tablet into a game controller for a Windows PC. The attached picture shows the ${d} to use.

HOW WE WORK
1. Start now with picture 1, without asking me anything. Show it, then stop and wait.
2. When I write "next", make the next picture. One picture per answer.
3. For every picture, give the image tool the complete scene text, all the rules below and the attached ${d} again. Do not shorten them.
4. Look at each picture before you show it to me. Check: ${check}. If something is wrong, make it again one time.
5. When I ask for a change, change only that one thing and keep everything else exactly the same.

FORMAT
${format}

RULES FOR EVERY PICTURE

${rules(dev)}

THE 8 PICTURES

${scenes.map((s) => `PICTURE ${s.nr} (${shapeText[s.shape]})\n${s.scene}`).join('\n\n')}

Start with picture 1 now.`;
}

/** One prompt for one picture, complete in itself: for a new chat, or to make one picture again. */
export const onePrompt = (dev, s) => `Make one store picture for my Android app, which turns a phone or tablet into a game controller for a Windows PC. The attached picture shows the ${dev} to use. Make it now, without asking me anything.

FORMAT
One ${shapeText[s.shape].replace(',', '')} picture, in the largest size you can make. ${CUT[s.shape]}

SCENE
${s.scene}

${rules(dev)}`;

const HEAD = (colour) => `The top quarter of the picture is empty ${colour} background, for a headline that is added later.`;

export const phone = [
  { nr: 1, shape: 'wide', headline: 'Your phone, your PC {gamepad}', screen: ['controller'], text: 'dark, marked word on a dark pill',
    alt: 'GamepadOS controller on a phone in front of a PC monitor, with a stone dragon climbing out of the game',
    scene: `Background: wall and floor in one plain bright orange. In the right two thirds of the picture stands one large monitor, facing the camera. It shows a cream-coloured desert canyon with dark rock arches. The surprise: a dragon made of pale cream stone climbs out of the monitor. Its head, neck and one spread wing reach over the upper right corner of the monitor into the room and throw a sharp shadow on the orange wall. The whole dragon stays inside the picture. In front of the monitor, close to the camera, one phone stands sideways (long side horizontal) on a small black stand. The phone is big, half as wide as the whole picture, and it is the first thing you notice. It covers only the lower part of the monitor. The dragon does not touch or cover the phone. The left third of the picture is empty orange background, for a headline that is added later.` },
  { nr: 2, shape: 'tall', headline: 'Tilt to {steer}', screen: ['racing'], text: 'dark, marked word orange',
    alt: 'Racing controller on a tilted phone, with a race car taking a bend at the same angle',
    scene: `Background: plain warm white. In the lower part of the picture one phone floats sideways (long side horizontal), three quarters as wide as the picture. It is turned like a steering wheel, about 15 degrees clockwise: its left end is higher, its right end is lower. Its front still faces the camera. Above it, in the middle of the picture, floats a thick slab of dark asphalt road with thin white edge lines. The road makes one tight right-hand bend and leans at the same angle as the phone. One large invented orange race car without any markings drifts through the bend, seen from behind at an angle, with a short fan of pale dust. The slab ends in a clean cut, well above the phone. Strong light from the upper left. ${HEAD('white')}` },
  { nr: 3, shape: 'tall', headline: 'Less {lag}, more play', screen: ['pressed'], text: 'warm white, marked word orange',
    alt: 'Controller on a phone, joined to a PC game by one straight line of light',
    scene: `Background: plain very dark brown. At the bottom a huge flat matte orange circle rises like a sun, almost as wide as the picture; its lower part is cut off by the lower edge of the picture. In front of the circle one phone floats sideways (long side horizontal) and level, three quarters as wide as the picture. In the middle of the picture, above the phone, one monitor faces the camera, two thirds as wide as the picture. It shows two slim invented robots in cream and bronze armour crossing swords, with a big white burst of sparks where the blades meet. The robots and the sparks stay inside the monitor. One perfectly straight, thin line of warm white light runs from the middle of the phone's upper edge straight up to the middle of the monitor's lower edge. The line does not cross the phone screen. ${HEAD('dark brown')}` },
  { nr: 4, shape: 'tall', headline: 'Four phones. One {PC}.', screen: ['controller', 'racing', 'racing', 'controller'], text: 'dark, marked word on a dark pill',
    alt: 'Four phones with controllers in front of one PC monitor that is split into four views',
    scene: `Background: one plain bright orange wall, seen exactly straight on. In the upper middle of the picture hangs one monitor, two thirds as wide as the picture. Thin black lines divide its picture into four equal parts, two above two. Each part shows the same pale desert race track with one small invented go-kart: one orange, one cream, one black, one tan. Below the monitor there are exactly four flat warm white panels on the wall, two above two, all the same size. In front of the middle of each panel floats exactly one phone, sideways (long side horizontal) and level. So there are exactly four phones, all identical and the same size, none touching another, with white visible all around each phone. ${HEAD('orange')}` },
  { nr: 5, shape: 'tall', headline: 'Build your own {layout}', screen: ['selected'], text: 'dark, marked word orange',
    alt: 'The layout editor on a phone, surrounded by loose buttons, sticks and a D-pad',
    scene: `Seen from exactly above, looking straight down on a plain warm white table. One phone lies sideways (long side horizontal) and level, just below the middle of the picture, three quarters as wide as the picture. Loose blank controller parts lie in tidy rows above and below the phone, like a kit before it is put together: glossy near-black round buttons in three sizes, two smooth black thumbsticks, one black plus-shaped pad, two long black rounded bars. One large round button is bright orange and hovers above the table, so its shadow is bigger and further away than the others. All parts are blank: no letters, no arrows. No part touches or covers the phone. Strong light from the upper left, crisp grey shadows. ${HEAD('white')}` },
  { nr: 6, shape: 'tall', headline: 'Feel the {game}', screen: ['racing'], text: 'warm white, marked word orange',
    alt: 'Racing controller on a phone in orange sand, with rings around it made by its vibration',
    scene: `Seen from exactly above, looking straight down. A thick bed of fine, bright orange sand covers the lower three quarters of the picture, from side to side. One phone lies sideways (long side horizontal) and level on the sand, in the middle of the sand, two thirds as wide as the picture. Its screen is perfectly clean, without a single grain. Around the phone the sand has formed five sharp, even ridges, one around the other, that follow the outline of the phone like rings in water, as if the phone had just given a strong buzz. Low, strong light from the left gives every ridge a dark shadow. Only at the outermost ridge a few grains jump up, far away from the phone. Above the sand, the top quarter of the picture is a smooth, empty, very dark brown surface, for a headline that is added later.` },
  { nr: 7, shape: 'tall', headline: 'Wi-Fi or {USB}', screen: ['connect'], text: 'dark, marked word orange',
    alt: 'The connect screen on a phone, with a USB cable below it and three arcs like radio waves above it',
    scene: `Seen from exactly above, looking straight down on a plain warm white table. One phone lies upright (long side vertical) in the lower half of the picture, in the centre, almost half as tall as the picture. Above its upper edge lie three separate pieces of thick, bright orange braided cable. Each piece is one clean curved arc: a small one, a medium one and a large one, one above the other with even gaps, like radio waves leaving the phone. The three arcs touch neither the phone nor each other. One more orange cable comes straight up from the bottom edge of the picture; its plain steel plug is plugged into the middle of the phone's lower edge. No cable crosses the phone. Crisp shadows. ${HEAD('white')}` },
  { nr: 8, shape: 'tall', headline: 'No extra {hardware}', screen: ['controller'], text: 'dark, marked word on a dark pill',
    alt: 'Controller on a phone whose shadow on the wall has the shape of a gamepad',
    scene: `Background: one smooth matte wall in plain bright orange, seen exactly straight on. One phone floats sideways (long side horizontal) and level in front of the wall, a little above the middle of the picture, three quarters as wide as the picture. One hard spotlight from high above throws one sharp, very dark shadow onto the wall below the phone. The surprise: the shadow is not a rectangle. It is the complete flat silhouette of a simple invented game controller, exactly the same on its left and right side: a wide rounded body, two short rounded grips pointing down, two equal small bumps on top. The shadow is as wide as the phone, lies completely below it and is not covered by it. It is only a flat shadow on the wall, not an object. Nothing else is in the picture. ${HEAD('orange')}` },
];

export const tablet = [
  { nr: 1, shape: 'wide', screen: ['controller'], alt: 'GamepadOS controller on a tablet in front of a PC monitor, with a stone dragon climbing out of the game',
    scene: `Background: wall and floor in one plain bright orange. At the left stands one large monitor, facing the camera, a little more than half as wide as the picture. It shows a cream-coloured desert canyon with dark rock arches. The surprise: a dragon made of pale cream stone climbs out of the monitor. Its head, neck and one spread wing reach over the upper right corner of the monitor into the room and throw a sharp shadow on the orange wall. The whole dragon stays inside the picture. At the lower right, closer to the camera, one tablet stands sideways (long side horizontal) on a small black stand, almost half as wide as the picture. It covers only the lower right corner of the monitor. The dragon is above the tablet and does not touch or cover it.` },
  { nr: 2, shape: 'wide', screen: ['racing'], alt: 'Racing controller on a tilted tablet, with a race car taking a bend at the same angle',
    scene: `Background: plain warm white. At the left one tablet floats sideways (long side horizontal), half as wide as the picture. It is turned like a steering wheel, about 10 degrees clockwise: its left end is higher, its right end is lower. Its front still faces the camera. At the right, clear of the tablet, floats a thick slab of dark asphalt road with thin white edge lines. The road makes one tight right-hand bend and leans at the same angle as the tablet. One large invented orange race car without any markings drifts through the bend, seen from behind at an angle, with a short fan of pale dust. Strong light from the upper left.` },
  { nr: 3, shape: 'wide', screen: ['pressed'], alt: 'Controller on a tablet, joined to a PC game by one straight line of light',
    scene: `Background: plain very dark brown. At the left there is a huge flat matte orange circle, almost as tall as the picture. In front of it one tablet floats sideways (long side horizontal) and level, almost half as wide as the picture. At the right one monitor faces the camera, a little smaller than the tablet. It shows two slim invented robots in cream and bronze armour crossing swords, with a big white burst of sparks where the blades meet. The robots and the sparks stay inside the monitor. One perfectly straight, thin line of warm white light runs level from the middle of the tablet's right edge to the middle of the monitor's left edge. The line does not cross the tablet screen.` },
  { nr: 4, shape: 'wide', screen: ['controller', 'racing', 'racing', 'controller'], alt: 'Four tablets with controllers beside one PC monitor that is split into four views',
    scene: `Background: one plain bright orange wall, seen exactly straight on. At the left hangs one monitor, two fifths as wide as the picture. Thin black lines divide its picture into four equal parts, two above two. Each part shows the same pale desert race track with one small invented go-kart: one orange, one cream, one black, one tan. At the right there are exactly four flat warm white panels on the wall, two above two, all the same size. In front of the middle of each panel floats exactly one tablet, sideways (long side horizontal) and level. So there are exactly four tablets, all identical and the same size, none touching another, with white visible all around each tablet.` },
  { nr: 5, shape: 'wide', screen: ['selected'], alt: 'The layout editor on a tablet, surrounded by loose buttons, sticks and a D-pad',
    scene: `Seen from exactly above, looking straight down on a plain warm white table. One tablet lies sideways (long side horizontal) and level in the centre, a little more than half as wide as the picture. Loose blank controller parts lie in tidy columns to the left and to the right of the tablet, like a kit before it is put together: glossy near-black round buttons in three sizes, two smooth black thumbsticks, one black plus-shaped pad, two long black rounded bars. One large round button is bright orange and hovers above the table, so its shadow is bigger and further away than the others. All parts are blank: no letters, no arrows. No part touches or covers the tablet. Strong light from the upper left, crisp grey shadows.` },
  { nr: 6, shape: 'wide', screen: ['home'], alt: 'The home screen with the controller layouts on a giant tablet standing in orange sand dunes',
    scene: `A wide desert of smooth, bright orange sand dunes under a plain warm white sky. One gigantic tablet stands sideways (long side horizontal) and upright in the sand like a monument, facing the camera, half as wide as the picture. The sand touches only its lower metal frame; the whole screen is free. At the left, far from the tablet and tiny next to it, one small invented cream race car without markings drives through the sand and leaves one long thin track. Low, strong sunlight from the left, long crisp shadows.` },
  { nr: 7, shape: 'wide', screen: ['connect'], alt: 'The connect screen on a tablet, with a USB cable at its side and three arcs like radio waves above it',
    scene: `Seen from exactly above, looking straight down on a plain warm white table. One tablet lies sideways (long side horizontal) and level in the lower middle of the picture, a little less than half as wide as the picture. Above its upper edge lie three separate pieces of thick, bright orange braided cable. Each piece is one clean, wide, shallow arc: a small one, a medium one and a large one, one above the other with even gaps, like radio waves leaving the tablet. The three arcs touch neither the tablet nor each other. One more orange cable comes straight in from the right edge of the picture; its plain steel plug is plugged into the middle of the tablet's right edge. No cable crosses the tablet. Crisp shadows.` },
  { nr: 8, shape: 'wide', screen: ['controller'], alt: 'Controller on a tablet whose shadow on the wall has the shape of a gamepad',
    scene: `Background: one smooth matte wall in plain bright orange, seen exactly straight on. One tablet floats sideways (long side horizontal) and level in front of the wall, in the left half of the picture, almost half as wide as the picture. One hard spotlight from the far left throws one sharp, very dark shadow onto the wall to the right of the tablet. The surprise: the shadow is not a rectangle. It is the complete flat silhouette of a simple invented game controller, exactly the same on its left and right side: a wide rounded body, two short rounded grips pointing down, two equal small bumps on top. The shadow is almost as wide as the tablet, lies completely to the right of it and is not covered by it. It is only a flat shadow on the wall, not an object. Nothing else is in the picture.` },
];

/** What to look at in every picture before it is saved. */
export const checks = [
  ['The number is right.', 'One phone (or tablet), and exactly four in picture 4.'],
  ['The screen is plain green.', 'Flat, empty, all four corners visible, nothing in front of it.'],
  ['No letters, numbers or logos.', 'Zoom in: look at the car, the loose buttons and the monitor.'],
  ['The headline space is empty.', 'Phone picture 1: the left third. Phone pictures 2 to 8: the top quarter. Tablet pictures need no space.'],
  ['No hands, no people, nothing real.', 'No car, controller or game that you recognise.'],
];

/** One sentence per fault. One fault at a time. */
export const fixes = [
  ['The screen is not plain green', 'Change only the screen of the device: make it one flat, pure green area (#00FF00) without reflection, shading, picture or icon. Keep everything else exactly the same.'],
  ['Something covers the screen', 'Move whatever is in front of the device away from it, so that the whole green screen with all four corners is visible. Keep everything else exactly the same.'],
  ['Letters, numbers or a logo appeared', 'Remove all letters, numbers, logos and symbols and leave plain surfaces there. Keep everything else exactly the same.'],
  ['Green light on other things', 'Remove the green light and the green reflections from everything except the screen of the device. Keep everything else exactly the same.'],
  ['The device is too small', 'Make only the device bigger, as large as the scene text says. Keep everything else exactly the same.'],
  ['The device is turned to the side', 'Show the device from the front, flat to the camera, as in the attached picture. Keep everything else exactly the same.'],
  ['No room for the headline', 'Leave the headline space from the scene text completely empty, only plain background. Move everything else a little and keep it the same.'],
  ['Not exactly four devices (picture 4)', 'There must be exactly four devices, one in front of each white panel, all identical and the same size. Keep everything else exactly the same.'],
  ['The shadow is a rectangle (picture 8)', 'Change only the shadow: make it the flat dark silhouette of a simple game controller with two grips and two small bumps on top. Keep everything else exactly the same.'],
  ['It looks like a real brand or game', 'Replace it with a completely invented design that does not look like any real product, car or game. Keep everything else exactly the same.'],
  ['The device looks different from before', 'Use exactly the device from the attached picture: pale metal frame, thin black border, no camera hole. Keep everything else exactly the same.'],
  ['The shape is wrong', 'Make the same picture again in the shape from the format rule (tall 9:16 or wide 16:9).'],
];
