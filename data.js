/* Herakles — static data: exercise library, programmes, starter foods, InBody history.
   No personal keys or secrets live in this file. */
const YT = id => 'https://youtu.be/' + id;

/* Exercise library. v = Jeff Nippard demo (YouTube id, from the Min-Max programme). d = how to do it. */
const EXERCISES = [
  // Legs
  {id:'squat', name:'Squat (hack, pendulum or Smith)', m:'Legs', v:'v3N4tpPpmyQ', d:'Feet shoulder-width, sit down between your heels to full depth, control the way down, drive up.'},
  {id:'smith-squat', name:'Smith machine squat', m:'Legs', v:'wSHxfQJe1ic', d:'Feet slightly forward of the bar, sit down to full depth, stand up through mid-foot.'},
  {id:'bb-squat', name:'Barbell squat', m:'Legs', v:'UGwmUJkTIx8', d:'Bar on upper back, brace, sit down between the heels, stand up.'},
  {id:'goblet-squat', name:'Goblet squat', m:'Legs', d:'Hold one dumbbell upright against your chest. Sit down between your heels as low as comfortable (a box behind you helps), stand back up.'},
  {id:'leg-press', name:'Leg press', m:'Legs', v:'ksBaBSfmZf4', d:'Feet low on the platform for quads, lower as deep as you can, press up without locking the knees.'},
  {id:'leg-ext', name:'Leg extension', m:'Legs', v:'G0_M9LBCT0o', d:'Seat right back, grip the handles hard to pin your hips, straighten fully, lower slowly.'},
  {id:'lying-leg-curl', name:'Lying leg curl', m:'Legs', v:'y28L1m1PYUQ', d:'Face down, pad just above the heels. Curl heels to bum, lower slowly into a full stretch. Hips stay down.'},
  {id:'seated-leg-curl', name:'Seated leg curl', m:'Legs', v:'oWJBLChYZOQ', d:'Lean forward slightly for a bigger stretch, curl down, control the return.'},
  {id:'bb-rdl', name:'Barbell RDL', m:'Legs', v:'xbnan2iNh-Q', d:'Hips back, bar slides down the thighs over mid-foot, neutral spine, squeeze glutes to stand.'},
  {id:'db-rdl', name:'Dumbbell RDL', m:'Legs', v:'CaryZp20CuI', d:'Dumbbells in front of the thighs, soft knees. Push hips back so they slide to just below the knee, flat back, then stand.'},
  {id:'smith-lunge', name:'Smith machine lunge', m:'Legs', v:'FPIsTw-jh5s', d:'Long stance, drop the back knee towards the floor, drive through the front heel. Minimise push from the back leg.'},
  {id:'db-lunge', name:'Dumbbell reverse lunge', m:'Legs', v:'9Pjs2YR2KcI', d:'Step one foot back, lower the back knee towards the floor, push through the front heel to return. Hold a rack for balance if needed.'},
  {id:'hip-thrust', name:'Machine hip thrust', m:'Glutes', v:'ELgSmlwFsFQ', d:'Upper back on the pad, drive hips up until your body is flat, squeeze hard at the top, lower slowly.'},
  {id:'bb-hip-thrust', name:'Barbell hip thrust', m:'Glutes', v:'8RwbLtfLu6A', d:'Upper back on a bench, bar over hips, drive up to flat, chin tucked.'},
  {id:'hip-abd', name:'Machine hip abduction', m:'Glutes', v:'iGd7fQffkkM', d:'Lean forward slightly, push knees out against the pads, control back.'},
  {id:'hyperext', name:'45° hyperextension', m:'Glutes', v:'1Rr1-FW6ZJs', d:'Round down, then squeeze the glutes to come up.'},
  {id:'standing-calf', name:'Standing calf raise', m:'Calves', v:'WMkCGNwo5ts', d:'1–2 s pause at the bottom, roll up through the ball of the foot.'},
  {id:'seated-calf', name:'Seated calf raise', m:'Calves', d:'Pad on the knees, raise heels as high as possible, pause at the bottom.'},
  {id:'nordic', name:'Nordic ham curl', m:'Legs', v:'UbNb5Tsl46c', d:'Anchor heels, lower your body forward as slowly as possible, push back up with the hands.'},
  // Chest
  {id:'bb-incline', name:'Barbell incline press', m:'Chest', v:'ad0NL7TH2-I', d:'30–45° bench, lower to upper chest, 1 s pause at the bottom, press up.'},
  {id:'db-incline', name:'Dumbbell incline press', m:'Chest', v:'dhSKkQdUzoA', d:'30–45° bench, lower deep, press up and slightly in.'},
  {id:'smith-incline', name:'Smith machine incline press', m:'Chest', v:'q3agRhqt_WA', d:'Incline bench under the bar, lower to upper chest, press.'},
  {id:'db-bench', name:'Dumbbell bench press', m:'Chest', v:'qmyToaabqdQ', d:'Flat bench, lower to chest with elbows ~45° from the body, press back up.'},
  {id:'smith-bench', name:'Smith machine bench press', m:'Chest', v:'cJ8JrXUQ3xQ', d:'Lower to mid-chest, press.'},
  {id:'machine-chest', name:'Machine chest press', m:'Chest', v:'qTSTOVVr8rU', d:'Handles at chest height, 1 s pause at the bottom under tension, press.'},
  {id:'pec-deck', name:'Pec deck', m:'Chest', v:'xei-JEpfAS4', d:'1 s pause in the stretch, squeeze the arms together.'},
  {id:'cable-flye', name:'Cable flye', m:'Chest', v:'FzWZ0eKMgoM', d:'Slight bend in the elbows, big stretch, hug the arms together.'},
  {id:'db-flye', name:'Dumbbell flye', m:'Chest', v:'RnGCu_t0B3w', d:'Wide arc, deep stretch, bring the dumbbells together over the chest.'},
  {id:'landmine', name:'Landmine press', m:'Shoulders', d:'Barbell with one end fixed in a floor holder. Hold the free end at chest height and press it up and forward until arms are straight.'},
  // Back
  {id:'pullup-wide', name:'Wide-grip pull-up', m:'Back', v:'oB27u_w3pX4', d:'Control the negative, full range. Add weight once 2 × 8 is clean.'},
  {id:'cg-pullup', name:'Close-grip pull-up', m:'Back', v:'3DnqKKfz6wY', d:'Narrow grip, chest to the bar, slow down.'},
  {id:'lat-wide', name:'Lat pulldown (wide grip)', m:'Back', v:'nDl3VjkLPQE', d:'Knees under the pad, pull the bar to the top of your chest, lean back slightly.'},
  {id:'cg-pulldown', name:'Close-grip lat pulldown', m:'Back', v:'7l859qd4E48', d:'Narrow V-handle, lean back ~15°, drive the elbows down.'},
  {id:'1arm-pulldown', name:'1-arm cable pulldown', m:'Back', v:'01pnZt1uVFI', d:'Pull the elbow down to your side, big stretch at the top.'},
  {id:'tbar', name:'Chest-supported T-bar row', m:'Back', v:'-FAxUZoPDc4', d:'Chest on the pad, elbows flared ~45°, squeeze hard at the top.'},
  {id:'machine-row', name:'Chest-supported machine row', m:'Back', v:'QZ7VZpjNTG8', d:'Chest against the pad, pull the handles to your ribs, squeeze shoulder blades together.'},
  {id:'db-row', name:'Chest-supported DB row', m:'Back', v:'Cmcv44jiQd0', d:'Face down on an incline bench, row the dumbbells to your hips.'},
  {id:'dead-hang', name:'Dead hang', m:'Back', v:'5M8uPbfQsbg', d:'Hang from the bar, shoulders active. Add a few seconds each week.'},
  {id:'supported-hang', name:'Supported hang', m:'Back', v:'5M8uPbfQsbg', d:'Hold the pull-up bar with feet on a box taking some weight. Each week let more weight into the hands.'},
  {id:'machine-shrug', name:'Machine shrug', m:'Back', v:'2KDc6iAcrAw', d:'Shrug up to your ears, use straps.'},
  {id:'kelso', name:'Kelso shrug', m:'Back', v:'qULwEAa7Lfo', d:'1 s pause at the top, let the blades peel apart.'},
  {id:'farmer', name:'Farmer carry', m:'Back', d:'A dumbbell in each hand, walk tall with shoulders down and back.'},
  // Shoulders
  {id:'cable-lat', name:'Cable lateral raise', m:'Shoulders', v:'DX1WzS7k0Uc', d:'Stand side-on, cable at hip height, raise to shoulder height (no higher), hand past the midline at the bottom.'},
  {id:'machine-lat', name:'Machine lateral raise', m:'Shoulders', v:'nc6pAci8Tpg', d:'Squeeze the side delt to move the weight.'},
  {id:'db-lat', name:'Dumbbell lateral raise', m:'Shoulders', v:'Z8OrSIk_574', d:'Raise out to the side, slight lean forward.'},
  {id:'y-raise', name:'Incline DB Y-raise', m:'Shoulders', v:'xaOQJjzNrd8', d:'30° bench, chest down, lift up and out in a Y.'},
  {id:'rev-pec', name:'1-arm reverse pec deck', m:'Shoulders', v:'WkI6IHmYORY', d:'Sweep the biggest semi-circle you can, squeeze the back of the shoulder.'},
  {id:'face-pull', name:'Face pull', m:'Shoulders', d:'Rope at forehead height, pull towards your face with elbows high, hands finishing beside your ears.'},
  // Arms
  {id:'ez-preacher', name:'EZ-bar preacher curl', m:'Arms', v:'zX0KvQCLbac', d:'Triceps pinned to the pad, full stretch at the bottom.'},
  {id:'db-preacher', name:'Dumbbell preacher curl', m:'Arms', v:'EWOxgi81xFA', d:'One arm at a time, full stretch.'},
  {id:'bayesian', name:'Bayesian cable curl', m:'Arms', v:'_w_Uan2dG-4', d:'Face away from the cable, deep stretch at the bottom, control the negative.'},
  {id:'cable-curl', name:'Cable biceps curl', m:'Arms', d:'Short bar on the low cable, elbows pinned to your sides, curl up, lower slowly.'},
  {id:'ez-curl', name:'EZ-bar curl', m:'Arms', v:'wXjPZdhUzBQ', d:'Elbows still, curl up, lower slowly.'},
  {id:'hammer', name:'Dumbbell hammer curl', m:'Arms', v:'AS4FeNiHyKg', d:'Neutral grip, curl up.'},
  {id:'incline-curl', name:'Incline dumbbell curl', m:'Arms', v:'Nf1_Ok0LDcI', d:'Lie back on an incline, arms hanging, curl.'},
  {id:'pressdown', name:'Triceps pressdown', m:'Arms', v:'B5S2mbg0g5c', d:'Elbows tucked at your sides, push down to straight arms, come up slowly.'},
  {id:'oh-cable-tri', name:'Overhead cable triceps extension', m:'Arms', v:'7GvY7yTEepM', d:'Face away from the cable, feel the stretch through the whole negative.'},
  {id:'skull', name:'Skull crusher', m:'Arms', v:'1n6xrEI5g0Q', d:'Lower the bar behind your head, extend.'},
  {id:'kickback', name:'Cable triceps kickback', m:'Arms', v:'FGJ64JyKod0', d:'Upper arm behind your torso throughout.'},
  // Core
  {id:'leg-raise', name:'Leg raise (hanging or captain\u2019s chair)', m:'Core', v:'4WTBHsoAS1I', d:'Slow, no swing. Ladder: bent-knee \u2192 straight-leg \u2192 toes-to-bar \u2192 dragon flag.'},
  {id:'dragon-flag', name:'Dragon flag', m:'Core', v:'p6VfK1YDhhQ', d:'Body straight from shoulders, lower slowly.'},
  {id:'bk-dragon', name:'Bent-knee dragon flag', m:'Core', v:'N7M5CR541Ak', d:'Knees bent, lower slowly.'},
  {id:'cable-crunch', name:'Kneeling cable crunch', m:'Core', v:'LvJM9V3D_CQ', d:'Kneel facing the high cable, rope beside your head, curl ribs towards hips.'},
  {id:'knee-tuck', name:'Seated bench knee tuck', m:'Core', d:'Sit on the end of a flat bench holding the edge, lean back a little, bring knees to chest, extend slowly.'},
];
const EX = Object.fromEntries(EXERCISES.map(e => [e.id, e]));

/* Programmes. s=sets, r=reps, rest=seconds, rir, w=warm-up sets, kg=starting weight (Penny), next=ladder step. */
const PROGRAMS = {
  tomas: {
    A: {name:'Full Body A', day:'Monday', items:[
      {ex:'squat', s:2, r:'6–8', rest:180, rir:'1–2', w:'2–4'},
      {ex:'bb-incline', s:2, r:'6–8', rest:180, rir:'1', w:'2–3'},
      {ex:'tbar', s:2, r:'8–10', rest:120, rir:'1', w:'1–2'},
      {ex:'lying-leg-curl', s:2, r:'8–10', rest:90, rir:'0–1', w:'1'},
      {ex:'cable-lat', s:2, r:'10–12', rest:60, rir:'0', w:'0–1'},
      {ex:'ez-preacher', s:2, r:'8–10', rest:75, rir:'0–1', w:'0–1'},
      {ex:'leg-raise', s:2, r:'8–12', rest:60, rir:'0–1', w:'0'},
    ]},
    B: {name:'Full Body B', day:'Wednesday', items:[
      {ex:'bb-rdl', s:2, r:'6–8', rest:180, rir:'2', w:'2–3'},
      {ex:'pullup-wide', s:2, r:'6–8', rest:150, rir:'1', w:'1–2'},
      {ex:'machine-chest', s:2, r:'8–10', rest:120, rir:'1', w:'1–2'},
      {ex:'leg-press', s:1, r:'8–10', rest:120, rir:'1', w:'2'},
      {ex:'y-raise', s:2, r:'10–12', rest:60, rir:'0–1', w:'0–1'},
      {ex:'oh-cable-tri', s:2, r:'8–10', rest:75, rir:'0–1', w:'0–1'},
      {ex:'cable-crunch', s:2, r:'10–12', rest:60, rir:'0–1', w:'0'},
    ]},
    C: {name:'Full Body C', day:'Friday', items:[
      {ex:'smith-lunge', s:2, r:'8 / leg', rest:120, rir:'1–2', w:'2'},
      {ex:'cg-pulldown', s:2, r:'8–10', rest:120, rir:'1', w:'1–2'},
      {ex:'pec-deck', s:2, r:'8–10', rest:90, rir:'0–1', w:'1'},
      {ex:'hip-thrust', s:2, r:'8–10', rest:120, rir:'1', w:'1–2'},
      {ex:'rev-pec', s:2, r:'10–12', rest:60, rir:'0', w:'0–1'},
      {ex:'bayesian', s:2, r:'10', rest:0, rir:'0–1', w:'0', note:'Superset with pressdown'},
      {ex:'pressdown', s:2, r:'10', rest:60, rir:'0–1', w:'0'},
      {ex:'standing-calf', s:2, r:'8–10', rest:60, rir:'0–1', w:'0–1'},
      {ex:'dead-hang', s:2, r:'max s', rest:60, rir:'–', w:'0'},
    ]},
  },
  penny: {
    A: {name:'Penny · Full Body A', day:'Monday', items:[
      {ex:'goblet-squat', s:3, r:'8–10', rest:120, rir:'2–3', kg:11},
      {ex:'landmine', s:3, r:'8–10', rest:120, rir:'2–3', kg:0, next:'One arm at a time, then half-kneeling one-arm DB press (4–6 kg)'},
      {ex:'machine-row', s:3, r:'10', rest:90, rir:'2–3', kg:22.5},
      {ex:'lying-leg-curl', s:2, r:'10–12', rest:90, rir:'2–3', kg:22.5},
      {ex:'cable-lat', s:2, r:'12–15', rest:60, rir:'2–3', kg:2.5},
      {ex:'cable-curl', s:2, r:'10–12', rest:60, rir:'2–3', kg:7.5},
      {ex:'knee-tuck', s:2, r:'10–12', rest:60, rir:'2–3', kg:0, next:'Captain\u2019s chair hold 10–15 s'},
    ]},
    B: {name:'Penny · Full Body B', day:'Wednesday', items:[
      {ex:'db-rdl', s:3, r:'8–10', rest:120, rir:'2–3', kg:9},
      {ex:'lat-wide', s:3, r:'8–10', rest:120, rir:'2–3', kg:25, next:'Assisted pull-up machine, ~40 kg assist'},
      {ex:'db-bench', s:3, r:'8–10', rest:120, rir:'2–3', kg:6},
      {ex:'leg-press', s:2, r:'10', rest:120, rir:'2–3', kg:55},
      {ex:'face-pull', s:2, r:'12–15', rest:60, rir:'2–3', kg:8.75},
      {ex:'pressdown', s:2, r:'10–12', rest:60, rir:'2–3', kg:11.25},
      {ex:'cable-crunch', s:2, r:'12–15', rest:60, rir:'2–3', kg:17.5},
    ]},
    C: {name:'Penny · Full Body C', day:'Friday', items:[
      {ex:'db-lunge', s:2, r:'8 / leg', rest:90, rir:'2–3', kg:0},
      {ex:'cg-pulldown', s:3, r:'8–10', rest:120, rir:'2–3', kg:25},
      {ex:'machine-chest', s:2, r:'10', rest:90, rir:'2–3', kg:17.5},
      {ex:'hip-thrust', s:3, r:'8–10', rest:120, rir:'2–3', kg:35},
      {ex:'rev-pec', s:2, r:'12–15', rest:60, rir:'2–3', kg:12.5},
      {ex:'farmer', s:3, r:'30 m', rest:60, rir:'–', kg:11},
      {ex:'seated-calf', s:2, r:'12–15', rest:60, rir:'2–3', kg:17.5},
      {ex:'supported-hang', s:3, r:'15–20 s', rest:60, rir:'–', kg:0, next:'Full dead hang 10–20 s'},
    ]},
  },
};

/* Day-of-week plan (0 = Sunday). */
const WEEK = {
  0:{t:'Rest', sub:'Long walk · batch-cook · plan the week'},
  1:{t:'Full Body A', key:'A', sub:'Morning, before your 13:00 lecture'},
  2:{t:'Boxing Fundamentals', sub:'Optional · Penny: Pilates or Just Ride'},
  3:{t:'Full Body B', key:'B', sub:'Morning, before your 16:30 lecture'},
  4:{t:'Rest', sub:'Lecture 16:30–19:30 · 5 min handstand at home'},
  5:{t:'Full Body C', key:'C', sub:'Any time'},
  6:{t:'Parkrun or HYROX', sub:'Then sauna & steam'},
};

/* Starter foods: per = grams the macros refer to (or 1 for a serving). */
const STARTER_FOODS = [
  {name:'Egg (large)', per:1, unit:'egg', kcal:72, p:6.3, c:0.4, f:4.8},
  {name:'0% Greek yoghurt', per:100, unit:'g', kcal:57, p:10.3, c:3.6, f:0.4},
  {name:'Cottage cheese', per:100, unit:'g', kcal:98, p:11, c:3.4, f:4.3},
  {name:'Chicken breast, cooked', per:100, unit:'g', kcal:165, p:31, c:0, f:3.6},
  {name:'Salmon fillet', per:100, unit:'g', kcal:208, p:20, c:0, f:13},
  {name:'5% beef mince, cooked', per:100, unit:'g', kcal:174, p:26, c:0, f:7.5},
  {name:'Basmati rice, cooked', per:100, unit:'g', kcal:130, p:2.7, c:28, f:0.3},
  {name:'Potatoes, boiled', per:100, unit:'g', kcal:87, p:1.9, c:20, f:0.1},
  {name:'Oats', per:100, unit:'g', kcal:379, p:13, c:66, f:7},
  {name:'Sourdough (slice)', per:1, unit:'slice', kcal:130, p:5, c:25, f:1},
  {name:'Banana', per:1, unit:'banana', kcal:105, p:1.3, c:27, f:0.4},
  {name:'Berries', per:100, unit:'g', kcal:50, p:0.8, c:12, f:0.3},
  {name:'Whey protein (scoop)', per:1, unit:'scoop', kcal:120, p:24, c:3, f:1.5},
  {name:'Olive oil (tbsp)', per:1, unit:'tbsp', kcal:119, p:0, c:0, f:13.5},
  {name:'Chili con carne + rice', per:1, unit:'portion', kcal:580, p:45, c:55, f:18},
  {name:'Daube provençale + potatoes', per:1, unit:'portion', kcal:600, p:48, c:50, f:18},
  {name:'Chicken & chorizo casserole', per:1, unit:'portion', kcal:540, p:45, c:35, f:22},
  {name:'Pot-au-feu + potatoes', per:1, unit:'portion', kcal:500, p:42, c:40, f:16},
  {name:'Turkish eggs + sourdough', per:1, unit:'portion', kcal:440, p:30, c:30, f:20},
  {name:'Pint of Guinness', per:1, unit:'pint', kcal:210, p:1.7, c:18, f:0},
  {name:'Spirit + soda', per:1, unit:'drink', kcal:65, p:0, c:0, f:0},
];

/* InBody history (all fasted / pre-training except where noted). */
const INBODY_SEED = [
  {date:'2026-04-14', weight:84.9, smm:36.1, fat:21.4, bf:25.2, visc:97.9, bmr:1742},
  {date:'2026-06-02', weight:82.0, smm:36.3, fat:18.3, bf:22.4, visc:83.1, bmr:1745},
  {date:'2026-06-17', weight:81.7, smm:35.9, fat:18.8, bf:23.0, visc:81.9, bmr:1728},
  {date:'2026-07-07', weight:80.2, smm:34.6, fat:19.5, bf:24.3, visc:83.0, bmr:1681, note:'After illness'},
  {date:'2026-09-15', weight:82.7, smm:36.0, fat:19.3, bf:23.3, visc:85.8, bmr:1740},
];
