/* =====================================================================
   Red Arrow ePOA — standalone plumbing
   Records go to a Google Sheet and ground audio to a Google Drive folder,
   both owned by the school, through one Apps Script web app.

   >>> EDIT THIS ONE LINE after you deploy the Apps Script (see SETUP.md).
   ===================================================================== */
/* Same-origin port: the Firebase SSR function serves /api/epoa/* with the
   __session cookie; no Apps Script, no PIN. Api.url()/pin() stay truthy so
   legacy gates (refreshList etc.) behave unchanged. */
window.EPOA_CONFIG = {
  api: '/api/epoa',
  school: 'Red Arrow Flight Academy'
};

const Api = {
  ok: false,
  err: '',
  url(){ return '/api/epoa'; },
  setUrl(){ /* no-op */ },
  pin(){ return 'x'; },
  setPin(){ /* no-op */ },

  async call(action, payload){
    let r;
    try {
      if (action === 'save') {
        const s = payload && payload.session ? payload.session : {};
        r = await fetch('/api/epoa/session', {
          method: 'POST', credentials: 'include', cache: 'no-store',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ id: s.id, data: s })
        });
      } else if (action === 'list') {
        r = await fetch('/api/epoa/list', { credentials: 'include', cache: 'no-store' });
      } else if (action === 'ping') {
        r = await fetch('/api/epoa/whoami', { credentials: 'include', cache: 'no-store' });
      } else {
        /* legacy actions without a v2 equivalent are treated as no-ops */
        return { ok: true };
      }
    } catch(e){ Api.err = 'No network answer from the records service.'; throw {code:'offline'}; }
    let j = null;
    try { j = await r.json(); } catch(e){
      Api.err = 'The records service answered with something unexpected.';
      throw {code:'bad_response'};
    }
    if (!r.ok){
      Api.err = j.error || 'Records service error: unknown';
      throw {code: j.error || 'error'};
    }
    Api.err = '';
    return j;
  }
};

function blobToB64(blob){
  return new Promise((res, rej) => {
    const fr = new FileReader();
    fr.onload = () => { const s = String(fr.result); res(s.slice(s.indexOf(',')+1)); };
    fr.onerror = () => rej({code:'read_error'});
    fr.readAsDataURL(blob);
  });
}

function saveBlob(blob, filename){
  try {
    const u = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = u; a.download = filename;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(()=>URL.revokeObjectURL(u), 30000);
  } catch(e){}
}



/* =====================================================================
   PLAN OF ACTION CONTENT — Private Pilot, Part 141, Red Arrow Flight Academy
   Transcribed from the five POA documents in use.
   ===================================================================== */
const T = (label, detail, extra) => Object.assign({type:'task', label, detail:detail||''}, extra||{});
const C = (label, sub) => ({type:'check', label, sub:sub||''});
const X = (label, detail) => ({type:'text', label, detail:detail||''});

const SCALE_123 = [
  '3 — Task successfully passed with a minimum score of 75%.',
  '2 — Minor deficiencies; retesting is not required, but the applicant will address them.',
  '1 — Deficiencies demonstrated; the task must be retested.'
];
const OPEN_BOOK = 'This is an open-book test, meaning you have access to any resources you would normally use during a flight. However, if I ask you a question and your first instinct is to refer to a resource, I may stop you and ask you to answer based on your knowledge. This is because I also need to evaluate your understanding of the subject.';

function prePhase(opts){
  opts = opts || {};
  const items = [
    {type:'qrcheck', key:'eval', label:'Applicant completes the instructor evaluation',
     sub:'Before the test begins — have the applicant scan the code and submit the evaluation of their flight instructor. Tick when it is done.'},
    C('Applicant greeting'),
    C('Confirmation of phase check'),
  ];
  items.push(C('Casual overview'));
  if (opts.recording) items.push(C('Advise applicant the ground portion is being recorded'));
  if (opts.openBook) items.push(X('Open-book statement', OPEN_BOOK));
  if (opts.scale) items.push(X('Evaluation scale', SCALE_123.join('\n')));
  return {id:'pre', title:'Pre-Phase Check', kind:'admin', items};
}

function adminChecks(opts){
  opts = opts || {};
  const items = [
    C('Review applicant’s folder'),
    C('Review applicant’s flightschedulepro.com file'),
    C('Government-issued ID', 'Names must match on all IDs'),
    C('Student pilot certificate'),
    C('Medical certificate', 'If they have one'),
    C('TSA', 'Applicant should have the applicable endorsement verifying U.S. citizenship, or applicable TSA approval'),
    C('Phase check application form complete')
  ];
  if (opts.ktResult) items.push(C('Pre-solo knowledge test result'));
  (opts.endorsements||[]).forEach(e => items.push(C(e, 'Endorsement')));
  if (opts.akt) {
    items.push(C('Aeronautical knowledge test report (AKTR)'));
    items.push(C('Deficiencies identified on airman knowledge test', 'Enter the codes in the Knowledge Test Deficiencies section'));
  }
  return {id:'admin', title:'Documents & Administrative', kind:'admin', items};
}

function preTest(){
  return {id:'brief', title:'Pre-Test Briefing', kind:'admin', items:[
    X('Three possible outcomes',
      'Satisfactory — proficiency, safety and good judgement.\nRetest — any unsatisfactory tasks will be retrained by the instructor and retested by the check instructor signing this POA.\nDiscontinuance — may be used at any point during the test. Credit will be given for any task completed.'),
    C('Briefed the three possible outcomes'),
    C('Advised notes will be taken to provide a thorough debrief'),
    C('Advised the oral portion will continue throughout the flight')
  ]};
}

/* ---- repeated flight tasks ---- */
const PREFLIGHT_INSPECTION = T('Preflight inspection',
  'Follow the checklist correctly and complete a normal preflight inspection under check instructor supervision.', {bul:[
  'Applicant identifies three components on the airplane as selected by the evaluator',
  'What would be considered a problem during the preflight?',
  'What actions would he/she take after identifying any issues?']});
const SAFETY_BRIEF = T('Safety briefing (CPI)', 'SP should brief the passenger on the use of seatbelts, exits and location of the fire extinguisher.');
const CHECKLIST_USE = T('Checklist use (CPI)', 'Demonstrate consistent use of the checklist appropriate to the phase of flight.');
const TAKEOFF_CLIMB = T('Normal takeoff and climb', '', {bul:[
  'Feet off the brakes once the takeoff roll is initiated (CPI)',
  'Maintain centerline and make takeoff callouts',
  'If a crosswind exists, apply appropriate rudder/aileron correction',
  'After 600 ft AGL, initiate the after-takeoff flow (CPI)',
  'When appropriate, continue the climb to the practice area incorporating any necessary checklist (CPI)']});
const TRIM = T('Use of trim', 'SP should constantly adjust trim for “hands off” flying in every phase of flight.', {bul:[
  'Set the intended pitch attitude and hold it with yoke pressure',
  'Set the correct power setting',
  'Trim to remove the pressure']});
const COLLISION = T('Collision avoidance (CPI)', 'Expected consistently, before every maneuver — plus a continuous scan for traffic.', {bul:[
  'Clear the blind spot before every turn — “clearing the wing” (CPI)',
  'Radio call stating intentions (CPI)',
  'Clearing turns — two 90° turns or one 180° (CPI)']});
const TURN_COORD = T('Turn coordination', 'SP should use appropriate rudder during the different phases of flight.');
const AFTER_LANDING = T('After landing, parking and securing', '', {bul:[
  'Completes the appropriate checklists',
  'Taxis the airplane back to parking',
  'Secures control wheel lock, pitot cover and chocks, and checks the aircraft in']});

/* ============================ PHASE 0 — SIM 1 ============================ */
const P0 = {
  id:'p0', code:'Phase 0', name:'Sim 1', scenarioNo:'Scenario 3', cert:'Private Pilot 141',
  meta:'Simulator — first phase check', scale:'123',
  sections:[
    prePhase({}),
    adminChecks({}),
    preTest(),
    {id:'scn', title:'Scenario', kind:'scenario', scenario:['Throughout your flight training, you have regaled your best friend with tales of thrilling adventures in the sky. His enthusiasm soared, and he couldn’t contain his excitement, asking if he could join you on a flight someday. As fate would have it, tomorrow marks his last chance to come along, as he is relocating for work.','Take into account your and your instructor’s actual weight, and your friend’s weight of 250 lb. Consider actual weather conditions.'], items:[
      T('Risk identification', 'What risks are associated with this flight?')
    ]},
    {id:'gnd', title:'Ground Portion', kind:'ground', lead:'Your friend continues asking questions about the flight.', items:[
      T('Airworthiness', '', {q:[
        'What documents have to be in the airplane for us to legally fly?',
        'When does the registration expire for your airplane?']}),
      T('Stall / spin', 'SP should understand from a theoretical standpoint what a stall/spin is.', {pick:4, q:[
        'What is a stall? Can we stall at any airspeed?',
        'Can we stall in any phase of flight (turns, climbs, descents)?',
        'How do we recover from a stall?',
        'What is an accelerated stall?',
        'What is a spin?',
        'How do we enter a spin?',
        'What does coordinated flight mean, and how can we identify that the aircraft is coordinated?',
        'How do we recover from a spin?']}),
      T('Operation of systems', 'Focus on a basic understanding of aircraft systems.', {q:[
        'What type of engine does the aircraft use?',
        'How many spark plugs does it use?',
        'How many cylinders?',
        'What are the magnetos?',
        'What does the carb heat do?',
        'Why do we need a battery in the airplane?',
        'How many volts is our battery?',
        'How many volts is our alternator?',
        'How many amps per hour does it charge?',
        'What does the pitot tube do?',
        'What does the static port do?',
        'What does the vacuum pump do?',
        'Which are your primary controls?',
        'How does the fuel system work?',
        'What grade of fuel do we use? What color is it?',
        'How many gallons of fuel can we carry? How do you know?',
        'Is all the fuel usable?']}),
      T('Performance', '', {q:[
        'What is the difference between AGL and MSL?',
        'What is pressure altitude?',
        'What is standard pressure and temperature?',
        'What is density altitude?',
        'What is the pressure and density altitude for today?',
        'Why is high density altitude bad?',
        'Does weight affect our takeoff and landing distances?',
        'What is the takeoff and landing performance for today’s flight?']}),
      T('Weight and balance', '', {q:[
        'Calculate W&B for today’s flight/scenario.',
        'How does an aft CG affect the airplane?',
        'How does a forward CG affect the airplane?']}),
      T('Runway incursion avoidance', '', {q:[
        'Select 3 runway markings from the chart',
        'Select 3 symbols from the KELP taxi diagram']})
    ]},
    {id:'inf', title:'Inflight', kind:'flight', items:[
      T('Taxi and takeoff procedures', '', {bul:[
        'Before taxiing, SP briefs the route to be taken using a taxi diagram and points out any potential hotspots (CPI)',
        'Before taking off, SP comes to a complete stop before the hold-short line, communicates intentions, visually clears the runway and pattern, then departs']})
    ]},
    {id:'flt', title:'Flight Portion', kind:'flight', items:[
      PREFLIGHT_INSPECTION, SAFETY_BRIEF, CHECKLIST_USE, TAKEOFF_CLIMB, TRIM, COLLISION, TURN_COORD,
      T('Maneuvering during slow flight', '', {bul:['Slow flight with flaps','Slow flight without flaps','Full recovery to cruise flight'], std:'Altitude ±200 ft · Heading ±20° · Airspeed +10/−5 kt · Bank ±10°'}),
      T('Stalls', 'Power-off stalls to the first indication (stall horn). SP should use the rudder correctly to control roll at high angles of attack and promptly recover with pitch followed by power.'),
      T('Crabbing', 'Demonstrate crabbing in coordinated flight.'),
      T('Sideslip', 'SP is able to perform a sideslip as required.')
    ]}
  ]
};

/* ====================== PHASE 2 — FIRST AIRPLANE ====================== */
const P2 = {
  id:'p2', code:'Phase 2', name:'First Airplane', scenarioNo:'Scenario 4', cert:'Private Pilot 141',
  meta:'First phase check in the airplane', scale:'123',
  sections:[
    prePhase({}),
    adminChecks({}),
    preTest(),
    {id:'scn', title:'Scenario', kind:'scenario', scenario:['Throughout your flight training, you have regaled your best friend with tales of thrilling adventures in the sky. His enthusiasm soared, and he couldn’t contain his excitement, asking if he could join you on a flight someday. As fate would have it, tomorrow marks his last chance to come along, as he is relocating for work.','Take into account your and your instructor’s actual weight, and your friend’s weight of 250 lb. Consider actual weather conditions.'], items:[
      T('Risk identification', 'What risks are associated with this flight?')
    ]},
    {id:'gnd', title:'Ground Portion', kind:'ground', lead:'Your friend continues asking questions about the flight.', items:[
      T('Airworthiness', '', {q:[
        'What documents have to be in the airplane for us to legally fly?',
        'When does the registration expire for your airplane?']}),
      T('Stall / spin', 'SP should understand from a theoretical standpoint what a stall/spin is.', {pick:4, q:[
        'What is a stall? Can we stall at any airspeed?',
        'Can we stall in any phase of flight (turns, climbs, descents)?',
        'How do we recover from a stall?',
        'What is an accelerated stall?',
        'What is a spin?',
        'How do we enter a spin?',
        'What does coordinated flight mean, and how can we identify that the aircraft is coordinated?',
        'How do we recover from a spin?']}),
      T('Operation of systems', 'Focus on a basic understanding of aircraft systems.', {q:[
        'What type of engine does the aircraft use?',
        'How many spark plugs does it use?',
        'How many cylinders?',
        'What are the magnetos?',
        'What does the carb heat do?',
        'Why do we need a battery in the airplane?',
        'How many volts is our battery?',
        'How many volts is our alternator?',
        'How many amps per hour does it charge?',
        'What does the pitot tube do?',
        'What does the static port do?',
        'What does the vacuum pump do?',
        'Which are your primary controls?',
        'How does the fuel system work?',
        'What grade of fuel do we use? What color is it?',
        'How many gallons of fuel can we carry? How do you know?',
        'Is all the fuel usable?']}),
      T('Performance', '', {q:[
        'What is the difference between AGL and MSL?',
        'What is pressure altitude?',
        'What is standard pressure and temperature?',
        'What is density altitude?',
        'What is the pressure and density altitude for today?',
        'Why is high density altitude bad?',
        'Does weight affect our takeoff and landing distances?',
        'What is the takeoff and landing performance for today’s flight?']}),
      T('Weight and balance', '', {q:[
        'Calculate W&B for today’s flight/scenario.',
        'How does an aft CG affect the airplane?',
        'How does a forward CG affect the airplane?']}),
      T('Crosswind taxi', 'Explain the correct technique for taxiing in a crosswind.'),
      T('Runway incursion avoidance', '', {q:[
        'Select 3 runway markings from the chart',
        'Select 3 symbols from the KLRU taxi diagram']})
    ]},
    {id:'inf', title:'Inflight', kind:'flight', items:[
      T('Taxi and takeoff procedures', '', {bul:[
        'Before taxiing, SP briefs the route to be taken using a taxi diagram and points out any potential hotspots (CPI)',
        'Before taking off, SP comes to a complete stop before the hold-short line, communicates intentions, visually clears the runway and pattern, then departs']})
    ]},
    {id:'flt', title:'Flight Portion', kind:'flight', items:[
      PREFLIGHT_INSPECTION, SAFETY_BRIEF, CHECKLIST_USE, TAKEOFF_CLIMB, TRIM, COLLISION, TURN_COORD,
      T('Maneuvering during slow flight', '', {bul:['Slow flight with flaps','Slow flight without flaps','Full recovery to cruise flight'], std:'Altitude ±200 ft · Heading ±20° · Airspeed +10/−5 kt · Bank ±10°'}),
      T('Stalls', 'SP should use the rudder correctly to control roll at high angles of attack and promptly recover with pitch followed by power.', {bul:['Power-on to the first indication (stall horn)','Power-off to the first indication (stall horn)']}),
      T('Crabbing', 'Demonstrate crabbing in coordinated flight.'),
      T('Sideslip', 'SP is able to perform a sideslip as required.'),
      T('Normal / crosswind approach and landing', '', {bul:['SP uses appropriate pitch and power settings','Lands with instructor assistance']}),
      AFTER_LANDING
    ]}
  ]
};

/* ========================= PHASE 5 — PRE-SOLO ========================= */
const P5 = {
  id:'p5', code:'Phase 5', name:'Pre-Solo', scenarioNo:'Scenario 1', cert:'Private Pilot 141',
  meta:'Pre-solo phase check', scale:'123',
  sections:[
    prePhase({openBook:true, scale:true}),
    adminChecks({ktResult:true, endorsements:['Pre-solo knowledge test endorsement','Pre-solo flight training endorsement']}),
    preTest(),
    {id:'scn', title:'Scenario', kind:'scenario', scenario:['After weeks of training, the day has finally arrived for your first solo flight. Your entire family has gathered to watch, but it hasn’t been without its challenges. The aircraft you had scheduled is undergoing a tire change, and you find yourself anxiously waiting, hoping that your plane will be ready soon. This is especially crucial because there is another lesson scheduled right after yours. Dispatch has kindly offered to provide you with an alternative aircraft, but unfortunately, your flight instructor has already left for lunch and is not responding to your phone calls to help you decide.'], items:[
      T('Plan the solo', 'Calculate W&B and performance for your solo. Use local weather at the ETD.')
    ]},
    {id:'gnd', title:'Ground Portion', kind:'ground', items:[
      T('Student pilot regulations', '', {q:[
        'Can you fly with passengers?',
        'Can you fly for business?',
        'What documents do they have to carry?']}),
      T('Logbook and certification endorsements', 'SP should hold the endorsements they need to fly solo legally — flight training and pre-solo written test endorsements completed — and must explain what endorsements they require and the limitations on them.', {bul:[
        'Initial solo endorsement','90-day re-endorsement','Cross-country endorsements']}),
      T('Student pilot limitations', 'SP should understand all limitations that could prohibit or limit flight.', {q:[
        'What limitations does the SP have in flying in weather?',
        'Ceiling requirements?',
        'Visibility requirements?',
        'Limitations on flying over clouds?',
        'Limitations on airspace?']}),
      T('Safety procedures and practices', 'Applicant must know the Red Arrow safety procedures, including how to dispatch a flight, the use of the PQ card, the use of a risk assessment card, and the procedure to divert a flight to an alternate airport if necessary.'),
      T('Certificates and documents', 'Applicant must explain what personal and aircraft certificates and documents are required for the solo flight to be legal.'),
      T('Systems', 'Evaluator must select at least 3 systems. Applicant should describe the components, how they work, and how to resolve possible emergencies.', {pick:3, q:[
        'Fuel system','Electrical system','Engine and ignition','Pitot/static system','Vacuum / gyroscopic instruments','Flight controls and trim','Brakes and landing gear','Lighting']}),
      T('Airworthiness requirements', 'SP should demonstrate the aircraft’s airworthiness and capability. Explain the required equipment for flight and procedures in case of any inoperative equipment.'),
      T('Weight and balance', 'SP calculates the aircraft W&B for the flight day using the correct data, and answers questions on how changes in CG affect flight characteristics.'),
      T('Performance and limitations', 'SP calculates the flight performance using the correct tables and information. Note whether the SP can explain what pressure and density altitude are and how they affect performance.'),
      T('Wind shear', '', {q:[
        'What is wind shear?',
        'When does it occur?',
        'What is the correct recovery procedure?']}),
      T('Wake turbulence', '', {q:[
        'What is wake turbulence?',
        'When is it more dangerous?',
        'What can we do to avoid it?']})
    ]},
    {id:'flt', title:'Flight Portion', kind:'flight', items:[
      T('Preflight inspection', 'Follow the checklist correctly and complete a normal preflight inspection under check instructor supervision.', {bul:[
        'CI asks questions on what the applicant is looking for',
        'What would be considered a problem during the preflight?',
        'What actions would he/she take after identifying any issues?']}),
      SAFETY_BRIEF, CHECKLIST_USE,
      T('Radio communications', 'SP performs radio communication without assistance at all necessary moments to avoid conflict.'),
      TAKEOFF_CLIMB, TRIM, COLLISION, TURN_COORD,
      T('Maneuvering during slow flight', '', {bul:['Slow flight with flaps','Slow flight without flaps'], std:'Altitude ±150 ft · Heading ±15° · Airspeed +10/−0 kt · Bank ±10°'}),
      T('Stalls', 'SP should use the rudder correctly to control roll at high angles of attack and promptly recover with pitch followed by power.', {bul:['Power-on to the first indication (stall horn)','Power-off to the first indication (stall horn)']}),
      T('Spin awareness and recovery procedures', 'SP should know the procedures for avoiding and recovering from unintentional spins.'),
      T('Basic instrument maneuvers', '', {std:'Altitude ±200 ft · Heading ±15° · Airspeed ±10 kt'}),
      T('180° turn (IR)', 'SP can demonstrate 180° turns during simulated instrument conditions.', {std:'Altitude ±200 ft · Heading ±15° · Airspeed ±10 kt'}),
      T('GPS (IR)', 'SP can operate the GPS without assistance in any direct-to / nearest-airport situation.'),
      T('Emergency operations', 'SP can perform memorized tasks as necessary, confirm actions with a checklist, and analyze and mitigate risks — without CI assistance.', {bul:[
        'Loss of power at altitude','Engine fire, wingtip fire and cabin fire','Loss of oil pressure and loss of electrical systems','Other at the discretion of the CI']}),
      T('Ground reference maneuvers', 'SP can correctly select an altitude to complete the maneuvers (per ACS).', {std:'Altitude ±150 ft · Airspeed ±10 kt'}),
      T('Traffic patterns', '', {bul:[
        'Safely enters the pattern','Promptly completes all necessary checklists','Communicates with other aircraft in the pattern','Identifies possible risks due to traffic and resolves them appropriately'], std:'Altitude ±150 ft · Airspeed ±10 kt'}),
      T('Go-around / rejected landing', 'One go-around must be done, either by SP decision or initiated by the CI.', {bul:[
        'Timely decision to discontinue the approach; applies takeoff power immediately',
        'Transitions to climb pitch attitude for Vy (+10/−5 kt)',
        'At a safe altitude, executes the takeoff flow and checklist as required']}),
      T('Normal / crosswind approach and landing', 'SP consistently and safely controls the airplane using proper wind correction techniques.', {bul:[
        'Three normal landings','No-flap landing','Engine-out from pattern altitude landing','Landing with no airspeed indicator']}),
      AFTER_LANDING
    ]}
  ]
};

/* ========================== PHASE 8 — PRE-XC ========================== */
const P8 = {
  id:'p8', code:'Stage 2 · Phase 8', name:'Pre-XC', scenarioNo:'', cert:'Private Pilot 141',
  meta:'Est. 4 hours — 2 flight, 2 ground', scale:'123',
  sections:[
    prePhase({openBook:true, scale:true}),
    adminChecks({ktResult:true, endorsements:['Pre-solo knowledge test endorsement','Pre-solo flight training endorsement','Cross-country training endorsement']}),
    preTest(),
    {id:'scn', title:'Scenario & Setup', kind:'scenario',
      scenario:['After enduring three weeks of patiently waiting for the weather to improve, it appears that the conditions are finally favorable for your solo cross-country flight. The timing couldn’t be more perfect as you have received clearance to fly to KSDL, and coincidentally, your best friend’s wedding is just two days away. Seizing this opportunity, you plan to combine your cross-country flight with attending the wedding.','Excitement fills your heart as this will be your inaugural solo cross-country flight as a student pilot, and you must thoroughly prepare for the journey ahead. Now, let’s strategize your cross-country flight plan, including a refueling stop, and ensure you are equipped to answer all the necessary questions for flying into KSDL.'],
      items:[
        X('Assignment', 'All questions and scenarios should be geared to understanding the applicant’s knowledge as the holder of a student pilot certificate.\nUnless otherwise indicated by the CI before the phase check, the SP should prepare a nav log and flight plan for a cross-country flight from KDNA to KTCS.\nEstimated 4 hours total — 2 hours flight, 2 hours ground. It is not required to fly the entire cross-country; after reaching a few waypoints the SP should divert to continue with the other tasks in the interest of time and efficiency.')
      ]},
    {id:'gnd', title:'Ground Portion', kind:'ground', items:[
      T('Review assigned cross-country flight', 'The use of ForeFlight or other electronic flight planning tools is prohibited; an electronic E6B is allowed.', {bul:[
        'Explain the route and altitude selected, considering direction of flight, obstacles and weather',
        'Explain the nav log calculations — true course, WCA, variation, deviation, ETA, GS']}),
      T('Appropriate logbook and certification endorsements', 'SP shows the endorsements they need to fly solo legally and understands what other endorsements they require.', {bul:[
        'Initial solo endorsement','90-day re-endorsement','Cross-country endorsements']}),
      T('FAA flight plan', '', {bul:[
        'Completes the flight plan and demonstrates knowledge of the aircraft equipment to be flown that day (equipment code)',
        'Explains the different methods to file a flight plan, and files it']}),
      T('Airspace', '', {bul:[
        'Identifies airspace on the charts, including B, C, D, E and G',
        'Explains special use airspace that impacts the flight',
        'Chart symbology']}),
      T('Weather', 'SP should interpret all weather information to make a go/no-go decision. At a minimum the SP must view and interpret:', {bul:[
        'Prog charts','Aviation forecast discussion','METARs / TAFs — able to read raw format','SIGMETs — what they are and the risks','AIRMETs — what they are and the risks','PIREPs — raw format','Radar','NOTAMs — which are relevant to the planned flight','TFRs','Weather phenomena: thunderstorms, icing, wind shear']}),
      T('Lost procedure', 'SP describes actions in response to the scenario proposed by the CI (the 6 C’s).'),
      T('System and equipment malfunctions', 'SP answers basic questions about aircraft systems and discusses possible emergencies, including how to resolve them efficiently.'),
      T('Route selection', 'SP selects safe routes, free of obstructions and hazardous weather.'),
      T('Flight publications and currency', 'They only need to use paper charts; everything else can be electronic from an official source.', {bul:[
        'Sectional','TAC charts','Chart supplements','NOTAMs']}),
      T('Obtain weather brief', 'Obtains an appropriate weather briefing from an FAA-approved source.'),
      T('Cross-country flight planning and performance', 'SP uses performance charts and completes planning for the route. ForeFlight or other electronic flight planning tools are not an acceptable substitute for a paper nav log.'),
      T('Emergency equipment and survival gear', 'SP identifies appropriate emergency equipment and ensures it is on board.'),
      T('Weight and balance', 'SP performs correct weight and balance calculations.')
    ]},
    {id:'flt', title:'Flight Portion', kind:'flight', items:[
      T('Preflight inspection', 'Follow the checklist correctly and complete a normal preflight inspection under check instructor supervision.'),
      SAFETY_BRIEF, CHECKLIST_USE,
      T('Cross-country navigation log', '', {bul:[
        'Completes and uses the navigation log',
        'On departure, writes down the departure time',
        'As the flight progresses, explains if the flight is behind or ahead of schedule for the leg flown',
        'Recalculates ETA for the next leg']}),
      T('Cockpit management', 'Cockpit remains organized, with all resources accessible to the pilot.'),
      T('Power settings and mixture control', 'Sets appropriate power settings and uses the correct procedure for leaning the mixture.', {bul:['Before takeoff','Cruise power setting','Before landing']}),
      T('Opening the flight plan', 'SP knows how to open the FAA flight plan. If FSS was not contacted via radio, SP explains the process.'),
      T('VFR flight following', '', {bul:[
        'SP follows and uses VFR radar services',
        'SP contacts Albuquerque Center and requests flight following',
        'Once the diversion is performed, the CI contacts ABQ Center to notify that the training flight is diverting; flight following can be cancelled at this time']}),
      T('Pilotage', 'SP interprets their current location by identifying landmarks and cross-referencing with the chart.', {std:'Altitude ±200 ft · Heading ±15°'}),
      T('Dead reckoning', '', {bul:['Fills out the nav log correctly','Able to recalculate changes to the flight plan'], std:'Altitude ±200 ft · Heading ±15°'}),
      T('Navigation systems and radar services', '', {bul:['Navigates to a VOR','Properly uses the federal airway system when applicable']}),
      T('Diversion to an alternate airport', '', {bul:[
        'CI selects an alternate airport; SP diverts to it',
        'Calculates time, distance and fuel',
        'Starts a clock to assist dead reckoning and verifies the correct heading using a plotter and visible landmarks']}),
      T('Lost procedures', 'SP follows the recommended lost procedures and confirms the current position.'),
      T('Emergency operations', 'SP follows manufacturer-recommended procedures, promptly using a checklist to confirm any memorized tasks.', {bul:['Full or partial loss of engine','Fire']}),
      T('Systems and equipment malfunctions', 'SP recognizes the malfunction and responds appropriately, using sound decision-making to apply recommended procedures, and identifies the initial indication of a malfunctioning system.', {bul:[
        'Loss of electrical system','Loss of pitot/static system','Loss of gyroscopic instruments','Loss of GPS','Low oil pressure indication']}),
      T('Emergency communications and ATC resources', 'SP demonstrates the ability to contact ATC resources for in-flight emergency assistance and radar services.', {bul:['VFR into IMC','Lost','Systems / equipment malfunctions']}),
      T('In-flight weather resources', 'SP uses in-flight weather resources for the most current weather — ATIS/AWOS, FSS, ATC, ADS-B weather.'),
      T('Closing flight plans', 'SP can successfully close the FAA flight plan.'),
      T('Normal / crosswind approach and landing', 'SP consistently and safely controls the airplane using proper wind correction techniques.', {bul:['Normal landings','Engine-out from pattern altitude landing']}),
      AFTER_LANDING
    ]}
  ]
};

/* =========================== PHASE 10 — FINAL ===========================
   Every task in the Private Pilot — Airplane ACS (FAA-S-ACS-6C, Nov 2023),
   airplane single-engine land. Seaplane and multiengine tasks are omitted.
   `oral: true` marks the tasks whose knowledge is covered in the ground
   portion per the Red Arrow final POA. */
/* Private Pilot — Airplane ACS (FAA-S-ACS-6C, Nov 2023) knowledge, risk
   management and skill elements, verbatim, airplane single-engine land.
   649 gradable elements across 45 tasks. K 166 · R 228 · S 255 */
const ACS_EL = {
  "I.A":     [["K1", "Certification requirements, recent flight experience, and recordkeeping."], ["K2", "Privileges and limitations."], ["K3", "Medical certificates: class, expiration, privileges, temporary disqualifications."], ["K4", "Documents required to exercise private pilot privileges."], ["K5", "Part 68 BasicMed privileges and limitations."], ["R1", "Proficiency versus currency."], ["R2", "Flying unfamiliar aircraft or operating with unfamiliar flight display systems and avionics."], ["S1", "Apply requirements to act as pilot-in-command (PIC) under Visual Flight Rules (VFR) in a scenario given by the evaluator."]],
  "I.B":     [["K1", "General airworthiness requirements and compliance for airplanes, including:", [["a", "Location and expiration dates of required aircraft certificates"], ["b", "Required inspections and airplane logbook documentation"], ["c", "Airworthiness Directives and Special Airworthiness Information Bulletins"], ["d", "Purpose and procedure for obtaining a special flight permit"], ["e", "Owner/Operator and pilot-in-command responsibilities"]]], ["K2", "Pilot-performed preventive maintenance."], ["K3", "Equipment requirements for day and night VFR flight, including:", [["a", "Flying with inoperative equipment"], ["b", "Using an approved Minimum Equipment List (MEL)"], ["c", "Kinds of Operation Equipment List (KOEL)"], ["d", "Required discrepancy records or placards"]]], ["K4", "Standard and special airworthiness certificates and their associated operational limitations."], ["R1", "Inoperative equipment discovered prior to flight."], ["S1", "Locate and describe airplane airworthiness and registration information."], ["S2", "Determine the airplane is airworthy in the scenario given by the evaluator."], ["S3", "Apply appropriate procedures for operating with inoperative equipment in the scenario given by the evaluator."]],
  "I.C":     [["K1", "Sources of weather data (e.g., National Weather Service, Flight Service) for flight planning purposes."], ["K2", "Acceptable weather products and resources required for preflight planning, current and forecast weather for departure, en route, and arrival phases of flight such as:", [["a", "Airport Observations (METAR and SPECI) and Pilot Observations (PIREP)"], ["b", "Surface Analysis Chart, Ceiling and Visibility Chart (CVA)"], ["c", "Terminal Aerodrome Forecasts (TAF)"], ["d", "Graphical Forecasts for Aviation (GFA)"], ["e", "Wind and Temperature Aloft Forecast (FB)"], ["f", "Convective Outlook (AC)"], ["g", "Inflight Aviation Weather Advisories including Airmen's Meteorological Information (AIRMET), Significant Meteorological Information (SIGMET), and Convective SIGMET"]]], ["K3", "Meteorology applicable to the departure, en route, alternate, and destination under visual flight rules (VFR) in Visual Meteorological Conditions (VMC), including expected climate and hazardous conditions such as:", [["a", "Atmospheric composition and stability"], ["b", "Wind (e.g., windshear, mountain wave, factors affecting wind, etc.)"], ["c", "Temperature and heat exchange"], ["d", "Moisture/precipitation"], ["e", "Weather system formation, including air masses and fronts"], ["f", "Clouds"], ["g", "Turbulence"], ["h", "Thunderstorms and microbursts"], ["i", "Icing and freezing level information"], ["j", "Fog/mist"], ["k", "Frost"], ["l", "Obstructions to visibility (e.g., smoke, haze, volcanic ash, etc.)"]]], ["K4", "Flight deck instrument displays of digital weather and aeronautical information."], ["R1", "Making the go/no-go and continue/divert decisions, including:", [["a", "Circumstances that would make diversion prudent"], ["b", "Personal weather minimums"], ["c", "Hazardous weather conditions, including known or forecast icing or turbulence aloft"]]], ["R2", "Use and limitations of:", [["a", "Installed onboard weather equipment"], ["b", "Aviation weather reports and forecasts"], ["c", "Inflight weather resources"]]], ["S1", "Use available aviation weather resources to obtain an adequate weather briefing."], ["S2", "Analyze the implications of at least three of the conditions listed in K3a through K3l, using actual weather or weather conditions provided by the evaluator."], ["S3", "Correlate weather information to make a go/no-go decision."]],
  "I.D":     [["K1", "Route planning, including consideration of different classes and special use airspace (SUA) and selection of appropriate and available navigation/communication systems and facilities.", [["a", "Use of an electronic flight bag (EFB), if used"]]], ["K2", "Altitude selection accounting for terrain and obstacles, glide distance of airplane, VFR cruising altitudes, and effect of wind."], ["K3", "Calculating:", [["a", "Time, climb and descent rates, course, distance, heading, true airspeed, and groundspeed"], ["b", "Estimated time of arrival, including conversion to universal coordinated time (UTC)"], ["c", "Fuel requirements, including reserve"]]], ["K4", "Elements of a VFR flight plan."], ["K5", "Procedures for filing, activating, and closing a VFR flight plan."], ["K6", "Inflight intercept procedures."], ["R1", "Pilot."], ["R2", "Aircraft."], ["R3", "Environment (e.g., weather, airports, airspace, terrain, obstacles)."], ["R4", "External pressures."], ["R5", "Limitations of air traffic control (ATC) services."], ["R6", "Fuel planning."], ["R7", "Use of an electronic flight bag (EFB), if used."], ["S1", "Prepare, present, and explain a cross-country flight plan assigned by the evaluator, including a risk analysis based on real-time weather, to the first fuel stop."], ["S2", "Apply pertinent information from appropriate and current aeronautical charts, Chart Supplements; Notices to Air Missions (NOTAMs) relative to airport, runway and taxiway closures; and other flight publications."], ["S3", "Create a navigation plan and simulate filing a VFR flight plan."], ["S4", "Recalculate fuel reserves based on a scenario provided by the evaluator."], ["S5", "Use an electronic flight bag (EFB), if applicable."]],
  "I.E":     [["K1", "Airspace classes and associated requirements and limitations."], ["K2", "Chart symbols."], ["K3", "Special use airspace (SUA), special flight rules areas (SFRA), temporary flight restrictions (TFR), and other airspace areas."], ["K4", "Special visual flight rules (VFR) requirements."], ["R1", "Various classes and types of airspace."], ["S1", "Identify and comply with the requirements for basic VFR weather minimums and flying in particular classes of airspace."], ["S2", "Correctly identify airspace and operate in accordance with associated communication and equipment requirements."], ["S3", "Identify the requirements for operating in SUA or within a TFR. Identify and comply with special air traffic rules (SATR) and SFRA operations, if applicable."]],
  "I.F":     [["K1", "Elements related to performance and limitations by explaining the use of charts, tables, and data to determine performance."], ["K2", "Factors affecting performance, including:", [["a", "Atmospheric conditions"], ["b", "Pilot technique"], ["c", "Airplane configuration"], ["d", "Airport environment"], ["e", "Loading [e.g., center of gravity (CG)]"], ["f", "Weight and balance"]]], ["K3", "Aerodynamics."], ["R1", "Use of performance charts, tables, and data."], ["R2", "Airplane limitations."], ["R3", "Possible differences between calculated performance and actual performance."], ["S1", "Compute the weight and balance, correct out-of-CG loading errors and determine if the weight and balance remains within limits during all phases of flight."], ["S2", "Use the appropriate airplane performance charts, tables, and data."]],
  "I.G":     [["K1", "Airplane systems, including:", [["a", "Primary flight controls"], ["b", "Secondary flight controls"], ["c", "Powerplant and propeller"], ["d", "Landing gear"], ["e", "Fuel, oil, and hydraulic"], ["f", "Electrical"], ["g", "Avionics"], ["h", "Pitot-static, vacuum/pressure, and associated flight instruments"], ["i", "Environmental"], ["j", "Deicing and anti-icing"], ["k", "Water rudders (ASES, AMES)"], ["l", "Oxygen system"]]], ["K2", "Indications of and procedures for managing system abnormalities or failures."], ["R1", "Detection of system malfunctions or failures."], ["R2", "Management of a system failure."], ["R3", "Monitoring and management of automated systems."], ["S1", "Operate at least three of the systems listed in K1a through K1l appropriately."], ["S2", "Complete the appropriate checklist(s)."]],
  "I.H":     [["K1", "Symptoms, recognition, causes, effects, and corrective actions associated with aeromedical and physiological issues, including:", [["a", "Hypoxia"], ["b", "Hyperventilation"], ["c", "Middle ear and sinus problems"], ["d", "Spatial disorientation"], ["e", "Motion sickness"], ["f", "Carbon monoxide poisoning"], ["g", "Stress"], ["h", "Fatigue"], ["i", "Dehydration and nutrition"], ["j", "Hypothermia"], ["k", "Optical illusions"], ["l", "Dissolved nitrogen in the bloodstream after scuba dives"]]], ["K2", "Regulations regarding use of alcohol and drugs."], ["K3", "Effects of alcohol, drugs, and over-the-counter medications."], ["K4", "Aeronautical Decision-Making (ADM) to include using Crew Resource Management (CRM) or Single- Pilot Resource Management (SRM), as appropriate."], ["R1", "Aeromedical and physiological issues."], ["R2", "Hazardous attitudes."], ["R3", "Distractions, task prioritization, loss of situational awareness, or disorientation."], ["R4", "Confirmation and expectation bias."], ["S1", "Associate the symptoms and effects for at least three of the conditions listed in K1a through K1l with the cause(s) and corrective action(s)."], ["S2", "Perform self-assessment, including fitness for flight and personal minimums, for actual flight or a scenario given by the evaluator."]],
  "II.A":    [["K1", "Pilot self-assessment."], ["K2", "Determining that the airplane to be used is appropriate and airworthy."], ["K3", "Airplane preflight inspection, including:", [["a", "Which items should be inspected"], ["b", "The reasons for checking each item"], ["c", "How to detect possible defects"], ["d", "The associated regulations"]]], ["K4", "Environmental factors, including weather, terrain, route selection, and obstructions."], ["R1", "Pilot."], ["R2", "Aircraft."], ["R3", "Environment (e.g., weather, airports, airspace, terrain, obstacles)."], ["R4", "External pressures."], ["R5", "Aviation security concerns."], ["S1", "Inspect the airplane with reference to an appropriate checklist."], ["S2", "Verify the airplane is in condition for safe flight and conforms to its type design."], ["S3", "Perform self-assessment."], ["S4", "Continue to assess the environment for safe flight."]],
  "II.B":    [["K1", "Passenger briefing requirements, including operation and required use of safety restraint systems."], ["K2", "Use of appropriate checklists."], ["K3", "Requirements for current and appropriate navigation data."], ["K4", "Securing items and cargo."], ["R1", "Use of systems or equipment, including automation and portable electronic devices."], ["R2", "Inoperative equipment."], ["R3", "Passenger distractions."], ["S1", "Secure all items in the aircraft."], ["S2", "Conduct an appropriate passenger briefing, including identifying the pilot-in-command (PIC), use of safety belts, shoulder harnesses, doors, passenger conduct, sterile aircraft, propeller blade avoidance, and emergency procedures."], ["S3", "Properly program and manage the aircraft’s automation, as applicable."], ["S4", "Appropriately manage risks by utilizing ADM, including SRM/CRM."]],
  "II.C":    [["K1", "Starting under various conditions."], ["K2", "Starting the engine(s) by use of external power."], ["K3", "Limitations associated with starting."], ["K4", "Conditions leading to and procedures for an aborted start."], ["R1", "Propeller safety."], ["S1", "Position the airplane properly considering structures, other aircraft, wind, and the safety of nearby persons and property."], ["S2", "Complete the appropriate checklist(s)."]],
  "II.D":    [["K1", "Current airport aeronautical references and information resources such as the Chart Supplement, airport diagram, and Notices to Air Missions (NOTAMs)."], ["K2", "Taxi instructions/clearances."], ["K3", "Airport markings, signs, and lights."], ["K4", "Visual indicators for wind."], ["K5", "Aircraft lighting, as appropriate."], ["K6", "Procedures for:", [["a", "Appropriate flight deck activities prior to taxi, including route planning and identifying the location of Hot Spots"], ["b", "Radio communications at towered and nontowered airports"], ["c", "Entering or crossing runways"], ["d", "Night taxi operations"], ["e", "Low visibility taxi operations"]]], ["R1", "Activities and distractions."], ["R2", "Confirmation or expectation bias as related to taxi instructions."], ["R3", "A taxi route or departure runway change."], ["R4", "Runway incursion."], ["S1", "Receive and correctly read back clearances/instructions, if applicable."], ["S2", "Use an airport diagram or taxi chart during taxi, if published, and maintain situational awareness."], ["S3", "Position the flight controls for the existing wind, if applicable."], ["S4", "Complete the appropriate checklist(s)."], ["S5", "Perform a brake check immediately after the airplane begins moving."], ["S6", "Maintain positive control of the airplane during ground operations by controlling direction and speed without excessive use of brakes."], ["S7", "Comply with airport/taxiway markings, signals, and air traffic control (ATC) clearances and instructions."], ["S8", "Position the airplane properly relative to hold lines."]],
  "II.F":    [["K1", "Purpose of before takeoff checklist items, including:", [["a", "Reasons for checking each item"], ["b", "Detecting malfunctions"], ["c", "Ensuring the aircraft is in safe operating condition as recommended by the manufacturer"]]], ["R1", "Division of attention while conducting before takeoff checks."], ["R2", "Unexpected runway changes by air traffic control (ATC)."], ["R3", "Wake turbulence."], ["R4", "Potential powerplant failure during takeoff or other malfunction considering operational factors such as airplane characteristics, runway/takeoff path length, surface conditions, environmental conditions, and obstructions."], ["S1", "Review takeoff performance."], ["S2", "Complete the appropriate checklist(s)."], ["S3", "Position the airplane appropriately considering wind direction and the presence of any aircraft, vessels, or buildings as applicable."], ["S4", "Divide attention inside and outside the flight deck."], ["S5", "Verify that engine parameters and airplane configuration are suitable."]],
  "III.A":   [["K1", "How to obtain appropriate radio frequencies."], ["K2", "Proper radio communication procedures and air traffic control (ATC) phraseology."], ["K3", "ATC light signal recognition."], ["K4", "Appropriate use of transponder(s)."], ["K5", "Lost communication procedures."], ["K6", "Equipment issues that could cause loss of communication."], ["K7", "Radar assistance."], ["K8", "National Transportation Safety Board (NTSB) accident/incident reporting."], ["K9", "Runway Status Lighting Systems."], ["R1", "Communication."], ["R2", "Deciding if and when to declare an emergency."], ["R3", "[Archived]"], ["R4", "Use of non-standard phraseology."], ["S1", "Select and activate appropriate frequencies."], ["S2", "Transmit using standard phraseology and procedures as specified in the Aeronautical Information Manual (AIM) and Pilot/Controller Glossary."], ["S3", "Acknowledge radio communications and comply with ATC instructions or as directed by the evaluator."]],
  "III.B":   [["K1", "Towered and nontowered airport operations."], ["K2", "Traffic pattern selection for the current conditions."], ["K3", "Right-of-way rules."], ["K4", "Use of automated weather and airport information."], ["R1", "Collision hazards."], ["R2", "Distractions, task prioritization, loss of situational awareness, or disorientation."], ["R3", "Windshear and wake turbulence."], ["S1", "Identify and interpret airport/seaplane base runways, taxiways, markings, signs, and lighting."], ["S2", "Comply with recommended traffic pattern procedures."], ["S3", "Correct for wind drift to maintain the proper ground track."], ["S4", "Maintain orientation with the runway/landing area in use."], ["S5", "Maintain traffic pattern altitude, ±100 feet, and the appropriate airspeed, ±10 knots."], ["S6", "Maintain situational awareness and proper spacing from other aircraft in the traffic pattern."]],
  "IV.A":    [["K1", "Effects of atmospheric conditions, including wind, on takeoff and climb performance."], ["K2", "Best angle of climb speed (VX) and best rate of climb speed (VY)."], ["K3", "Appropriate airplane configuration."], ["R1", "Selection of runway or takeoff path based on aircraft performance and limitations, available distance, and wind."], ["R2", "Effects of:", [["a", "Crosswind"], ["b", "Windshear"], ["c", "Tailwind"], ["d", "Wake turbulence"], ["e", "Takeoff surface/condition"]]], ["R3", "Abnormal operations, including planning for:", [["a", "Rejected takeoff"], ["b", "Potential engine failure in takeoff/climb phase of flight"]]], ["R4", "Collision hazards."], ["R5", "Low altitude maneuvering, including stall, spin, or controlled flight into terrain (CFIT)."], ["R6", "Distractions, task prioritization, loss of situational awareness, or disorientation."], ["R7", "Runway incursion."], ["S1", "Complete the appropriate checklist(s)."], ["S2", "Make radio calls as appropriate."], ["S3", "Verify assigned/correct runway or takeoff path."], ["S4", "Determine wind direction with or without visible wind direction indicators."], ["S5", "Position the flight controls for the existing wind, if applicable."], ["S6", "Clear the area, taxi into takeoff position, and align the airplane on the runway centerline (ASEL, AMEL) or takeoff path (ASES, AMES).", [["a", "Retract the water rudders, as appropriate (ASES, AMES)"]]], ["S7", "Advance the throttle smoothly to takeoff power and confirm proper engine and flight instrument indications prior to rotation.", [["a", "Establish and maintain the most efficient planing/lift-off attitude, and correct for porpoising or skipping (ASES, AMES)"]]], ["S8", "Avoid excessive water spray on the propeller(s) (ASES, AMES)."], ["S9", "Rotate and lift off at the recommended airspeed and accelerate to VY."], ["S10", "[Archived]"], ["S11", "Establish a pitch attitude to maintain the manufacturer’s recommended speed or VY, +10/-5 knots."], ["S12", "Configure the airplane in accordance with manufacturer’s guidance."], ["S13", "Maintain VY +10/-5 knots to a safe maneuvering altitude."], ["S14", "Maintain directional control and proper wind-drift correction throughout takeoff and climb."], ["S15", "Comply with noise abatement procedures, as applicable."]],
  "IV.B":    [["K1", "A stabilized approach, including energy management concepts."], ["K2", "Effects of atmospheric conditions, including wind, on approach and landing performance."], ["K3", "Wind correction techniques on approach and landing."], ["R1", "Selection of runway/landing surface, approach path, and touchdown area based on pilot capability, aircraft performance and limitations, available distance, and wind."], ["R2", "Effects of:", [["a", "Crosswind"], ["b", "Windshear"], ["c", "Tailwind"], ["d", "Wake turbulence"], ["e", "Landing surface/condition"]]], ["R3", "Planning for:", [["a", "Rejected landing and go-around"], ["b", "Land and hold short operations (LAHSO)"]]], ["R4", "Collision hazards."], ["R5", "Low altitude maneuvering, including stall, spin, or controlled flight into terrain (CFIT)."], ["R6", "Distractions, task prioritization, loss of situational awareness, or disorientation."], ["S1", "Complete the appropriate checklist(s)."], ["S2", "Make radio calls as appropriate."], ["S3", "Ensure the airplane is aligned with the correct/assigned runway or landing surface."], ["S4", "Scan the runway or landing surface and adjoining area for traffic and obstructions."], ["S5", "Select and aim for a suitable touchdown point considering the wind conditions, landing surface, and obstructions."], ["S6", "Establish the recommended approach and landing configuration, airspeed, and trim, and adjust pitch attitude and power as required to maintain a stabilized approach."], ["S7", "Maintain manufacturer’s published approach airspeed or in its absence not more than 1.3 times the stalling speed or the minimum steady flight speed in the landing configuration (VSO), +10/-5 knots with gust factor applied."], ["S8", "Maintain directional control and appropriate crosswind correction throughout the approach and landing."], ["S9", "Make smooth, timely, and correct control application during round out and touchdown."], ["S10", "Touch down at a proper pitch attitude, within 400 feet beyond or on the specified point, with no side drift, and with the airplane’s longitudinal axis aligned with and over the runway center/landing path."], ["S11", "Execute a timely go-around if the approach cannot be made within the tolerances specified above or for any other condition that may result in an unsafe approach or landing."], ["S12", "Use runway incursion avoidance procedures, if applicable."]],
  "IV.C":    [["K1", "Effects of atmospheric conditions, including wind, on takeoff and climb performance."], ["K2", "Best angle of climb speed (VX) and best rate of climb speed (VY)."], ["K3", "Appropriate airplane configuration."], ["K4", "Ground effect."], ["K5", "Importance of weight transfer from wheels to wings."], ["K6", "Left turning tendencies."], ["R1", "Selection of runway based on pilot capability, airplane performance and limitations, available distance, and wind."], ["R2", "Effects of:", [["a", "Crosswind"], ["b", "Windshear"], ["c", "Tailwind"], ["d", "Wake turbulence"], ["e", "Takeoff surface/condition"]]], ["R3", "Abnormal operations, including planning for:", [["a", "Rejected takeoff"], ["b", "Potential engine failure in takeoff/climb phase of flight"]]], ["R4", "Collision hazards."], ["R5", "Low altitude maneuvering, including stall, spin, or controlled flight into terrain (CFIT)."], ["R6", "Distractions, task prioritization, loss of situational awareness, or disorientation."], ["S1", "Complete the appropriate checklist(s)."], ["S2", "Make radio calls as appropriate."], ["S3", "Verify assigned/correct runway."], ["S4", "Determine wind direction with or without visible wind direction indicators."], ["S5", "Position the flight controls for the existing wind, if applicable."], ["S6", "Clear the area, maintain necessary flight control inputs, taxi into takeoff position and align the airplane on the runway centerline without stopping, while advancing the throttle smoothly to takeoff power."], ["S7", "Confirm takeoff power and proper engine and flight instrument indications."], ["S8", "Establish and maintain a pitch attitude that transfers the weight of the airplane from the wheels to the wings as rapidly as possible."], ["S9", "Lift off at the lowest possible airspeed and remain in ground effect while accelerating to VX or VY, as appropriate."], ["S10", "Establish a pitch attitude for VX or VY, as appropriate, and maintain selected airspeed +10/-5 knots during the climb."], ["S11", "Configure the airplane after a positive rate of climb has been verified or in accordance with airplane manufacturer’s instructions."], ["S12", "Maintain VX or VY, as appropriate, +10/-5 knots to a safe maneuvering altitude."], ["S13", "Maintain directional control and proper wind-drift correction throughout takeoff and climb."], ["S14", "Comply with noise abatement procedures, as applicable."]],
  "IV.D":    [["K1", "A stabilized approach, including energy management concepts."], ["K2", "Effects of atmospheric conditions, including wind, on approach and landing performance."], ["K3", "Wind correction techniques on approach and landing."], ["R1", "Selection of runway based on pilot capability, airplane performance and limitations, available distance, and wind."], ["R2", "Effects of:", [["a", "Crosswind"], ["b", "Windshear"], ["c", "Tailwind"], ["d", "Wake turbulence"], ["e", "Landing surface/condition"]]], ["R3", "Planning for:", [["a", "Rejected landing and go-around"], ["b", "Land and hold short operations (LAHSO)"]]], ["R4", "Collision hazards."], ["R5", "Low altitude maneuvering, including stall, spin, or controlled flight into terrain (CFIT)."], ["R6", "Distractions, task prioritization, loss of situational awareness, or disorientation."], ["S1", "Complete the appropriate checklist(s)."], ["S2", "Make radio calls as appropriate."], ["S3", "Ensure the airplane is aligned with the correct/assigned runway."], ["S4", "Scan the landing runway and adjoining area for traffic and obstructions."], ["S5", "Select and aim for a suitable touchdown point considering the wind conditions, landing surface, and obstructions."], ["S6", "Establish the recommended approach and landing configuration, airspeed, and trim, and adjust pitch attitude and power as required to maintain a stabilized approach."], ["S7", "Maintain manufacturer’s published approach airspeed or in its absence not more than 1.3 VSO, +10/-5 knots with gust factor applied."], ["S8", "Maintain directional control and appropriate crosswind correction throughout the approach and landing."], ["S9", "Make smooth, timely, and correct control inputs during the round out and touchdown, and, for tricycle gear airplanes, keep the nose wheel off the surface until loss of elevator effectiveness."], ["S10", "Touch down at a proper pitch attitude with minimum sink rate, no side drift, and with the airplane’s longitudinal axis aligned with the center of the runway."], ["S11", "Maintain elevator as recommended by manufacturer during rollout and exit the “soft” area at a speed that would preclude sinking into the surface."], ["S12", "Execute a timely go-around if the approach cannot be made within the tolerances specified above or for any other condition that may result in an unsafe approach or landing."], ["S13", "Maintain proper position of the flight controls and sufficient speed to taxi while on the soft surface."]],
  "IV.E":    [["K1", "Effects of atmospheric conditions, including wind, on takeoff and climb performance."], ["K2", "Best angle of climb speed (VX) and best rate of climb speed (VY)."], ["K3", "Appropriate airplane configuration."], ["R1", "Selection of runway based on pilot capability, airplane performance and limitations, available distance, and wind."], ["R2", "Effects of:", [["a", "Crosswind"], ["b", "Windshear"], ["c", "Tailwind"], ["d", "Wake turbulence"], ["e", "Takeoff surface/condition"]]], ["R3", "Abnormal operations, including planning for:", [["a", "Rejected takeoff"], ["b", "Potential engine failure in takeoff/climb phase of flight"]]], ["R4", "Collision hazards."], ["R5", "Low altitude maneuvering, including stall, spin, or controlled flight into terrain (CFIT)."], ["R6", "Distractions, task prioritization, loss of situational awareness, or disorientation."], ["S1", "Complete the appropriate checklist(s)."], ["S2", "Make radio calls as appropriate."], ["S3", "Verify assigned/correct runway."], ["S4", "Determine wind direction with or without visible wind direction indicators."], ["S5", "Position the flight controls for the existing wind, if applicable."], ["S6", "Clear the area, taxi into takeoff position, and align the airplane on the runway centerline utilizing maximum available takeoff area."], ["S7", "Apply brakes while setting engine power to achieve maximum performance."], ["S8", "Confirm takeoff power prior to brake release and verify proper engine and flight instrument indications prior to rotation."], ["S9", "Rotate and lift off at the recommended airspeed and accelerate to the recommended obstacle clearance airspeed or VX, +10/-5 knots."], ["S10", "Establish a pitch attitude to maintain the recommended obstacle clearance airspeed or VX, +10/-5 knots until the obstacle is cleared or until the airplane is 50 feet above the surface."], ["S11", "Establish a pitch attitude for VY and accelerate to VY +10/-5 knots after clearing the obstacle or at 50 feet AGL if simulating an obstacle."], ["S12", "Configure the airplane in accordance with the manufacturer’s guidance after a positive rate of climb has been verified."], ["S13", "Maintain VY +10/-5 knots to a safe maneuvering altitude."], ["S14", "Maintain directional control and proper wind-drift correction throughout takeoff and climb."], ["S15", "Comply with noise abatement procedures, as applicable."]],
  "IV.F":    [["K1", "A stabilized approach, including energy management concepts."], ["K2", "Effects of atmospheric conditions, including wind, on approach and landing performance."], ["K3", "Wind correction techniques on approach and landing."], ["R1", "Selection of runway based on pilot capability, airplane performance and limitations, available distance, and wind."], ["R2", "Effects of:", [["a", "Crosswind"], ["b", "Windshear"], ["c", "Tailwind"], ["d", "Wake turbulence"], ["e", "Landing surface/condition"]]], ["R3", "Planning for:", [["a", "Rejected landing and go-around"], ["b", "Land and hold short operations (LAHSO)"]]], ["R4", "Collision hazards."], ["R5", "Low altitude maneuvering, including stall, spin, or controlled flight into terrain (CFIT)."], ["R6", "Distractions, task prioritization, loss of situational awareness, or disorientation."], ["S1", "Complete the appropriate checklist(s)."], ["S2", "Make radio calls as appropriate."], ["S3", "Ensure the airplane is aligned with the correct/assigned runway."], ["S4", "Scan the landing runway and adjoining area for traffic and obstructions."], ["S5", "Select and aim for a suitable touchdown point considering the wind conditions, landing surface, and obstructions."], ["S6", "Establish the recommended approach and landing configuration, airspeed, and trim, and adjust pitch attitude and power as required to maintain a stabilized approach."], ["S7", "Maintain manufacturer’s published approach airspeed or in its absence not more than 1.3 VSO, +10/-5 knots with gust factor applied."], ["S8", "Maintain directional control and appropriate crosswind correction throughout the approach and landing."], ["S9", "Make smooth, timely, and correct control application before, during, and after touchdown."], ["S10", "Touch down at a proper pitch attitude within 200 feet beyond or on the specified point, threshold markings, or runway numbers, with no side drift, minimum float, and with the airplane's longitudinal axis aligned with and over the runway centerline."], ["S11", "Use manufacturer’s recommended procedures for airplane configuration and braking."], ["S12", "Execute a timely go-around if the approach cannot be made within the tolerances specified above or for any other condition that may result in an unsafe approach or landing."], ["S13", "Use runway incursion avoidance procedures, if applicable."]],
  "IV.M":    [["K1", "Concepts of energy management during a forward slip approach."], ["K2", "Effects of atmospheric conditions, including wind, on approach and landing performance."], ["K3", "Wind correction techniques during forward slip."], ["K4", "When and why a forward slip approach is used during an approach."], ["R1", "Selection of runway/landing surface, approach path, and touchdown area based on pilot capability, aircraft performance and limitations, available distance, and wind."], ["R2", "Effects of:", [["a", "Crosswind"], ["b", "Windshear"], ["c", "Tailwind"], ["d", "Wake turbulence"], ["e", "Landing surface/condition"]]], ["R3", "Planning for:", [["a", "Rejected landing and go-around"], ["b", "Land and hold short operations (LAHSO)"]]], ["R4", "Collision hazards."], ["R5", "Low altitude maneuvering, including stall, spin, or controlled flight into terrain (CFIT)."], ["R6", "Distractions, task prioritization, loss of situational awareness, or disorientation."], ["R7", "Forward slip operations, including fuel flowage, tail stalls with flaps, and airspeed control."], ["R8", "Surface contact with the airplane’s longitudinal axis misaligned."], ["R9", "Unstable approach."], ["S1", "Complete the appropriate checklist(s)."], ["S2", "Make radio calls as appropriate."], ["S3", "Plan and follow a flightpath to the selected landing area considering altitude, wind, terrain, and obstructions."], ["S4", "Select the most suitable touchdown point based on wind, landing surface, obstructions, and airplane limitations."], ["S5", "Position airplane on downwind leg, parallel to landing runway or selected landing surface."], ["S6", "Configure the airplane correctly."], ["S7", "As necessary, correlate crosswind with direction of forward slip and transition to side slip before touchdown."], ["S8", "Touch down at a proper pitch attitude, within 400 feet beyond or on the specified point, with no side drift, and with the airplane’s longitudinal axis aligned with and over the runway center/landing path."], ["S9", "Maintain a ground track aligned with the runway center/landing path."]],
  "IV.N":    [["K1", "A stabilized approach, including energy management concepts."], ["K2", "Effects of atmospheric conditions, including wind and density altitude, on a go-around or rejected landing."], ["K3", "Wind correction techniques on takeoff/departure and approach/landing."], ["R1", "Delayed recognition of the need for a go-around/rejected landing."], ["R2", "Delayed performance of a go-around at low altitude."], ["R3", "Power application."], ["R4", "Configuring the airplane."], ["R5", "Collision hazards."], ["R6", "Low altitude maneuvering, including stall, spin, or controlled flight into terrain (CFIT)."], ["R7", "Distractions, task prioritization, loss of situational awareness, or disorientation."], ["R8", "Runway incursion."], ["R9", "Managing a go-around/rejected landing after accepting a LAHSO clearance."], ["S1", "Complete the appropriate checklist(s)."], ["S2", "Make radio calls as appropriate."], ["S3", "Make a timely decision to discontinue the approach to landing."], ["S4", "Apply takeoff power immediately and transition to climb pitch attitude for VX or VY as appropriate +10/-5 knots."], ["S5", "Configure the airplane after a positive rate of climb has been verified or in accordance with airplane manufacturer’s instructions."], ["S6", "Maneuver to the side of the runway/landing area when necessary to clear and avoid conflicting traffic."], ["S7", "Maintain VY +10/-5 knots to a safe maneuvering altitude."], ["S8", "Maintain directional control and proper wind-drift correction throughout the climb."], ["S9", "Use runway incursion avoidance procedures, if applicable."]],
  "V.A":     [["K1", "How to conduct a proper steep turn."], ["K2", "Aerodynamics associated with steep turns, including:", [["a", "Maintaining coordinated flight"], ["b", "Overbanking tendencies"], ["c", "Maneuvering speed, including the impact of weight changes"], ["d", "Load factor and accelerated stalls"], ["e", "Rate and radius of turn"]]], ["R1", "Division of attention between aircraft control and orientation."], ["R2", "Collision hazards."], ["R3", "Low altitude maneuvering, including stall, spin, or controlled flight into terrain (CFIT)."], ["R4", "Distractions, task prioritization, loss of situational awareness, or disorientation."], ["R5", "Uncoordinated flight."], ["S1", "Clear the area."], ["S2", "Establish the manufacturer's recommended airspeed; or if one is not available, an airspeed not to exceed the maneuvering speed (VA)."], ["S3", "Roll into a coordinated 360° steep turn with approximately a 45° bank."], ["S4", "Perform the Task in the opposite direction, as specified by evaluator."], ["S5", "Maintain the entry altitude ±100 feet, airspeed ±10 knots, bank ±5°, and roll out on the entry heading ±10°."]],
  "V.B":     [["K1", "Purpose of ground reference maneuvers."], ["K2", "Effects of wind on ground track and relation to a ground reference."], ["K3", "Effects of bank angle and groundspeed on rate and radius of turn."], ["K4", "Relationship of rectangular course to airport traffic pattern."], ["R1", "Division of attention between aircraft control and orientation."], ["R2", "Collision hazards."], ["R3", "Low altitude maneuvering, including stall, spin, or controlled flight into terrain (CFIT)."], ["R4", "Distractions, task prioritization, loss of situational awareness, or disorientation."], ["R5", "Uncoordinated flight."], ["S1", "Clear the area."], ["S2", "Select a suitable ground reference area, line, or point as appropriate."], ["S3", "Plan the maneuver:", [["a", "Rectangular course: enter a left or right pattern, 600 to 1,000 feet above ground level (AGL) at an appropriate distance from the selected reference area, 45° to the downwind leg"], ["b", "S-turns: enter perpendicular to the selected reference line, 600 to 1,000 feet AGL at an appropriate distance from the selected reference area"], ["c", "Turns around a point: enter at an appropriate distance from the reference point, 600 to 1,000 feet AGL at an appropriate distance from the selected reference area"]]], ["S4", "Apply adequate wind-drift correction during straight and turning flight to maintain a constant ground track around a rectangular reference area, or to maintain a constant radius turn on each side of a selected reference line or point."], ["S5", "If performing S-Turns, reverse the turn directly over the selected reference line; if performing turns around a point, complete turns in either direction, as specified by the evaluator."], ["S6", "Divide attention between airplane control, traffic avoidance and the ground track while maintaining coordinated flight."], ["S7", "Maintain altitude ±100 feet; maintain airspeed ±10 knots."]],
  "VI.A":    [["K1", "Pilotage and dead reckoning."], ["K2", "Magnetic compass errors."], ["K3", "Topography."], ["K4", "Selection of appropriate:", [["a", "Route"], ["b", "Altitude(s)"], ["c", "Checkpoints"]]], ["K5", "Plotting a course, including:", [["a", "Determining heading, speed, and course"], ["b", "Wind correction angle"], ["c", "Estimating time, speed, and distance"], ["d", "True airspeed and density altitude"]]], ["K6", "Power setting selection."], ["K7", "Planned calculations versus actual results and required corrections."], ["R1", "Collision hazards."], ["R2", "Distractions, task prioritization, loss of situational awareness, or disorientation."], ["R3", "Unplanned fuel/power consumption, if applicable."], ["S1", "Prepare and use a flight log."], ["S2", "Navigate by pilotage."], ["S3", "Navigate by means of pre-computed headings, groundspeeds, elapsed time, and reference to landmarks or checkpoints."], ["S4", "Use the magnetic direction indicator in navigation, including turns to headings."], ["S5", "Verify position within three nautical miles of the flight-planned route."], ["S6", "Arrive at the en route checkpoints within five minutes of the initial or revised estimated time of arrival (ETA) and provide a destination estimate."], ["S7", "Maintain the selected altitude, ±200 feet and heading, ±15°."]],
  "VI.B":    [["K1", "Ground-based navigation (identification, orientation, course determination, equipment, tests, regulations, interference, appropriate use of navigation data, and signal integrity)."], ["K2", "Satellite-based navigation (e.g., equipment, regulations, authorized use of databases, and Receiver Autonomous Integrity Monitoring (RAIM))."], ["K3", "Radar assistance to visual flight rules (VFR) aircraft (e.g., operations, equipment, available services, traffic advisories)."], ["K4", "Transponder (Mode(s) A, C, and S) and Automatic Dependent Surveillance-Broadcast (ADS-B)."], ["R1", "Management of automated navigation and autoflight systems."], ["R2", "Distractions, task prioritization, loss of situational awareness, or disorientation."], ["R3", "Limitations of the navigation system in use."], ["R4", "Loss of a navigation signal."], ["R5", "Use of an electronic flight bag (EFB), if used."], ["S1", "Use an airborne electronic navigation system."], ["S2", "Determine the airplane’s position using the navigation system."], ["S3", "Intercept and track a given course, radial, or bearing."], ["S4", "Recognize and describe the indication of station or waypoint passage."], ["S5", "Recognize signal loss or interference and take appropriate action, if applicable."], ["S6", "Use proper communication procedures when utilizing radar services."], ["S7", "Maintain the selected altitude, ±200 feet and heading, ±15°."]],
  "VI.C":    [["K1", "Selecting an alternate destination."], ["K2", "Situations that require deviations from flight plan or air traffic control (ATC) instructions."], ["R1", "Collision hazards."], ["R2", "Distractions, task prioritization, loss of situational awareness, or disorientation."], ["R3", "Circumstances that would make diversion prudent."], ["R4", "Selecting an appropriate airport or seaplane base."], ["R5", "Using available resources (e.g., automation, ATC, and flight deck planning aids)."], ["S1", "Select a suitable destination and route for diversion."], ["S2", "Make a reasonable estimate of heading, groundspeed, arrival time, and fuel required to the “divert to” destination."], ["S3", "Maintain the selected altitude, ±200 feet and heading, ±15°."], ["S4", "Update/interpret weather in flight."], ["S5", "Use displays of digital weather and aeronautical information, as applicable to maintain situational awareness."], ["S6", "Promptly divert toward the destination."]],
  "VI.D":    [["K1", "Methods to determine position."], ["K2", "Assistance available if lost (e.g., radar services, communication procedures)."], ["R1", "Collision hazards."], ["R2", "Distractions, task prioritization, loss of situational awareness, or disorientation."], ["R3", "Recording times over waypoints."], ["R4", "When to seek assistance or declare an emergency in a deteriorating situation."], ["S1", "Use an appropriate method to determine position."], ["S2", "Maintain an appropriate heading and climb as necessary."], ["S3", "Identify prominent landmarks."], ["S4", "Use navigation systems/facilities or contact an ATC facility for assistance."], ["S5", "Select an appropriate course of action."]],
  "VII.A":   [["K1", "Aerodynamics associated with slow flight in various airplane configurations, including the relationship between angle of attack, airspeed, load factor, power setting, airplane weight and center of gravity, airplane attitude, and yaw effects."], ["R1", "Inadvertent slow flight and flight with a stall warning, which could lead to loss of control."], ["R2", "Range and limitations of stall warning indicators (e.g., aircraft buffet, stall horn, etc.)."], ["R3", "Uncoordinated flight."], ["R4", "Effect of environmental elements on airplane performance (e.g., turbulence, microbursts, and high- density altitude)."], ["R5", "Collision hazards."], ["R6", "Distractions, task prioritization, loss of situational awareness, or disorientation."], ["S1", "Clear the area."], ["S2", "Select an entry altitude that allows the Task to be completed no lower than 1,500 feet above ground level (AGL) (ASEL, ASES) or 3,000 feet AGL (AMEL, AMES)."], ["S3", "Establish and maintain an airspeed at which any further increase in angle of attack, increase in load factor, or reduction in power, would result in a stall warning (e.g., aircraft buffet, stall horn, etc.)."], ["S4", "Accomplish coordinated straight-and-level flight, turns, climbs, and descents with the aircraft configured as specified by the evaluator without a stall warning (e.g., aircraft buffet, stall horn, etc.)."], ["S5", "Maintain the specified altitude, ±100 feet; specified heading, ±10°; airspeed, +10/-0 knots; and specified angle of bank, ±10°."]],
  "VII.B":   [["K1", "Aerodynamics associated with stalls in various airplane configurations, including the relationship between angle of attack, airspeed, load factor, power setting, airplane weight and center of gravity, airplane attitude, and yaw effects."], ["K2", "Stall characteristics as they relate to airplane design, and recognition impending stall and full stall indications using sight, sound, or feel."], ["K3", "Factors and situations that can lead to a power-off stall and actions that can be taken to prevent it."], ["K4", "Fundamentals of stall recovery."], ["R1", "Factors and situations that could lead to an inadvertent power-off stall, spin, and loss of control."], ["R2", "Range and limitations of stall warning indicators (e.g., aircraft buffet, stall horn, etc.)."], ["R3", "Stall warning(s) during normal operations."], ["R4", "Stall recovery procedure."], ["R5", "Secondary stalls, accelerated stalls, and cross-control stalls."], ["R6", "Effect of environmental elements on airplane performance related to power-off stalls (e.g., turbulence, microbursts, and high-density altitude)."], ["R7", "Collision hazards."], ["R8", "Distractions, task prioritization, loss of situational awareness, or disorientation."], ["S1", "Clear the area."], ["S2", "Select an entry altitude that allows the Task to be completed no lower than 1,500 feet above ground level (AGL) (ASEL, ASES) or 3,000 feet AGL (AMEL, AMES)."], ["S3", "Configure the airplane in the approach or landing configuration, as specified by the evaluator, and maintain coordinated flight throughout the maneuver."], ["S4", "Establish a stabilized descent."], ["S5", "Transition smoothly from the approach or landing attitude to a pitch attitude that induces a stall."], ["S6", "Maintain a specified heading ±10° if in straight flight; maintain a specified angle of bank not to exceed 20°, ±10° if in turning flight, while inducing the stall."], ["S7", "Acknowledge cues of the impending stall and then recover promptly after a full stall occurs."], ["S8", "Execute a stall recovery in accordance with procedures set forth in the Pilot's Operating Handbook (POH) or Airplane Flight Manual (AFM)."], ["S9", "Configure the airplane as recommended by the manufacturer, and accelerate to best angle of climb speed (VX) or best rate of climb speed (VY)."], ["S10", "Return to the altitude, heading, and airspeed specified by the evaluator."], ["S11", "Use single-pilot resource management (SRM) or crew resource management (CRM), as appropriate."]],
  "VII.C":   [["K1", "Aerodynamics associated with stalls in various airplane configurations, including the relationship between angle of attack, airspeed, load factor, power setting, airplane weight and center of gravity, airplane attitude, and yaw effects."], ["K2", "Stall characteristics as they relate to airplane design, and recognition impending stall and full stall indications using sight, sound, or feel."], ["K3", "Factors and situations that can lead to a power-on stall and actions that can be taken to prevent it."], ["K4", "Fundamentals of stall recovery."], ["R1", "Factors and situations that could lead to an inadvertent power-on stall, spin, and loss of control."], ["R2", "Range and limitations of stall warning indicators (e.g., aircraft buffet, stall horn, etc.)."], ["R3", "Stall warning(s) during normal operations."], ["R4", "Stall recovery procedure."], ["R5", "Secondary stalls, accelerated stalls, elevator trim stalls, and cross-control stalls."], ["R6", "Effect of environmental elements on airplane performance related to power-on stalls (e.g., turbulence, microbursts, and high-density altitude)."], ["R7", "Collision hazards."], ["R8", "Distractions, task prioritization, loss of situational awareness, or disorientation."], ["S1", "Clear the area."], ["S2", "Select an entry altitude that allows the Task to be completed no lower than 1,500 feet above ground level (AGL) (ASEL, ASES) or 3,000 feet AGL (AMEL, AMES)."], ["S3", "Establish the takeoff, departure, or cruise configuration, as specified by the evaluator, and maintain coordinated flight throughout the maneuver."], ["S4", "Set power (as assigned by the evaluator) to no less than 65 percent power."], ["S5", "Transition smoothly from the takeoff or departure attitude to the pitch attitude that induces a stall."], ["S6", "Maintain a specified heading, ±10° if in straight flight; maintain a specified angle of bank not to exceed 20°, ±10° if in turning flight, while inducing the stall."], ["S7", "Acknowledge cues of the impending stall and then recover promptly after a full stall occurs."], ["S8", "Execute a stall recovery in accordance with procedures set forth in the Pilot's Operating Handbook (POH)/Flight Manual (FM)."], ["S9", "Configure the airplane as recommended by the manufacturer, and accelerate to best angle of climb speed (VX) or best rate of climb speed (VY)."], ["S10", "Return to the altitude, heading, and airspeed specified by the evaluator."], ["S11", "Use single-pilot resource management (SRM) or crew resource management (CRM), as appropriate."]],
  "VII.D":   [["K1", "Aerodynamics associated with spins in various airplane configurations, including the relationship between angle of attack, airspeed, load factor, power setting, airplane weight and center of gravity, airplane attitude, and yaw effects."], ["K2", "What causes a spin and how to identify the entry, incipient, and developed phases of a spin."], ["K3", "Spin recovery procedure."], ["R1", "Factors and situations that could lead to inadvertent spin and loss of control."], ["R2", "Range and limitations of stall warning indicators (e.g., aircraft buffet, stall horn, etc.)."], ["R3", "Spin recovery procedure."], ["R4", "Effect of environmental elements on airplane performance related to spins (e.g., turbulence, microbursts, and high-density altitude)."], ["R5", "Collision hazards."], ["R6", "Distractions, task prioritization, loss of situational awareness, or disorientation."]],
  "VIII.A":  [["K1", "Flight instruments as they relate to:", [["a", "Instrument limitations and potential errors"], ["b", "Indication of the aircraft attitude"], ["c", "Function and operation"], ["d", "Proper instrument cross-check techniques"]]], ["R1", "Instrument flying hazards, including failure to maintain visual flight rules (VFR), spatial disorientation, loss of control, fatigue, stress, and emergency off airport landings."], ["R2", "When to seek assistance or declare an emergency in a deteriorating situation."], ["R3", "Collision hazards."], ["R4", "Distractions, task prioritization, loss of situational awareness, or disorientation."], ["R5", "Fixation and omission."], ["R6", "Instrument Interpretation."], ["R7", "Control application solely by reference to instruments."], ["R8", "Trimming the aircraft."], ["S1", "Maintain straight-and-level flight using proper instrument cross-check and interpretation, and coordinated control application."], ["S2", "Maintain altitude ±200 feet, heading ±20°, and airspeed ±10 knots."]],
  "VIII.B":  [["K1", "Flight instruments as they relate to:", [["a", "Instrument limitations and potential errors"], ["b", "Indication of the aircraft attitude"], ["c", "Function and operation"], ["d", "Proper instrument cross-check techniques"]]], ["R1", "Instrument flying hazards, including failure to maintain visual flight rules (VFR), spatial disorientation, loss of control, fatigue, stress, and emergency off airport landings."], ["R2", "When to seek assistance or declare an emergency in a deteriorating situation."], ["R3", "Collision hazards."], ["R4", "Distractions, task prioritization, loss of situational awareness, or disorientation."], ["R5", "Fixation and omission."], ["R6", "Instrument Interpretation."], ["R7", "Control application solely by reference to instruments."], ["R8", "Trimming the aircraft."], ["S1", "Transition to the climb pitch attitude and power setting on an assigned heading using proper instrument cross-check and interpretation, and coordinated flight control application."], ["S2", "Climb at a constant airspeed to specific altitudes in straight flight and turns."], ["S3", "Level off at the assigned altitude and maintain altitude ±200 feet, heading ±20°, and airspeed ±10 knots."]],
  "VIII.C":  [["K1", "Flight instruments as they relate to:", [["a", "Instrument limitations and potential errors"], ["b", "Indication of the aircraft attitude"], ["c", "Function and operation"], ["d", "Proper instrument cross-check techniques"]]], ["R1", "Instrument flying hazards, including failure to maintain visual flight rules (VFR), spatial disorientation, loss of control, fatigue, stress, and emergency off airport landings."], ["R2", "When to seek assistance or declare an emergency in a deteriorating situation."], ["R3", "Collision hazards."], ["R4", "Distractions, task prioritization, loss of situational awareness, or disorientation."], ["R5", "Fixation and omission."], ["R6", "Instrument Interpretation."], ["R7", "Control application solely by reference to instruments."], ["R8", "Trimming the aircraft."], ["S1", "Transition to the descent pitch attitude and power setting on an assigned heading using proper instrument cross-check and interpretation, and coordinated flight control application."], ["S2", "Descend at a constant airspeed to specific altitudes in straight flight and turns."], ["S3", "Level off at the assigned altitude and maintain altitude ±200 feet, heading ±20°, and airspeed ±10 knots."]],
  "VIII.D":  [["K1", "Flight instruments as they relate to:", [["a", "Instrument limitations and potential errors"], ["b", "Indication of the aircraft attitude"], ["c", "Function and operation"], ["d", "Proper instrument cross-check techniques"]]], ["R1", "Instrument flying hazards, including failure to maintain visual flight rules (VFR), spatial disorientation, loss of control, fatigue, stress, and emergency off airport landings."], ["R2", "When to seek assistance or declare an emergency in a deteriorating situation."], ["R3", "Collision hazards."], ["R4", "Distractions, task prioritization, loss of situational awareness, or disorientation."], ["R5", "Fixation and omission."], ["R6", "Instrument Interpretation."], ["R7", "Control application solely by reference to instruments."], ["R8", "Trimming the aircraft."], ["S1", "Turn to headings, maintain altitude ±200 feet, maintain a standard rate turn, roll out on the assigned heading ±10°, and maintain airspeed ±10 knots."]],
  "VIII.E":  [["K1", "Prevention of unusual attitudes, including flight causal, physiological, and environmental factors, and system and equipment failures.", [["a", "[Archived]"], ["b", "[Archived]"], ["c", "[Archived]"], ["d", "[Archived]"]]], ["K2", "Procedures for recovery from unusual attitudes in flight."], ["K3", "Procedures available to safely regain visual meteorological conditions (VMC) after flight into inadvertent instrument meteorological conditions or unintended instrument meteorological conditions (IIMC)/(UIMC)."], ["K4", "Appropriate use of automation, if applicable."], ["R1", "Situations that could lead to loss of control in-flight (LOC-I) or unusual attitudes in-flight (e.g., stress, task saturation, inadequate instrument scan distractions, and spatial disorientation)."], ["R2", "[Archived]"], ["R3", "Collision hazards."], ["R4", "Distractions, task prioritization, loss of situational awareness, or disorientation."], ["R5", "Interpreting flight instruments."], ["R6", "[Archived]"], ["R7", "Operating envelope considerations."], ["R8", "Control input errors, inducing undesired aircraft attitudes."], ["R9", "Assessment of the unusual attitude."], ["S1", "Use proper instrument cross-check and interpretation to identify an unusual attitude (including both nose-high and nose-low) in flight, and apply the appropriate flight control, power input, and aircraft configuration in the correct sequence, to return to a stabilized level flight attitude."], ["S2", "Use single-pilot resource management (SRM) or crew resource management (CRM), as appropriate."]],
  "VIII.F":  [["K1", "Operating communications equipment, including identifying and selecting radio frequencies, requesting and following air traffic control (ATC) instructions."], ["K2", "Operating navigation equipment, including functions and displays, and following bearings, radials, or courses."], ["K3", "Air traffic control facilities and services."], ["R1", "When to seek assistance or declare an emergency in a deteriorating situation."], ["R2", "Using available resources (e.g., automation, ATC, and flight deck planning aids)."], ["S1", "Maintain airplane control while selecting proper communications frequencies, identifying the appropriate facility, and managing navigation equipment."], ["S2", "Comply with ATC instructions."], ["S3", "[Archived]"]],
  "IX.A":    [["K1", "Situations that would require an emergency descent (e.g., depressurization, smoke, or engine fire)."], ["K2", "Immediate action items and emergency procedures."], ["K3", "Airspeed, including airspeed limitations."], ["K4", "Aircraft performance and limitations."], ["R1", "Altitude, wind, terrain, obstructions, gliding distance, and available landing distance considerations."], ["R2", "Collision hazards."], ["R3", "Configuring the airplane."], ["R4", "Distractions, task prioritization, loss of situational awareness, or disorientation."], ["S1", "Clear the area."], ["S2", "Establish and maintain the appropriate airspeed and configuration appropriate to the scenario specified by the evaluator and as covered in Pilot's Operating Handbook (POH)/Airplane Flight Manual (AFM) for the emergency descent."], ["S3", "Maintain orientation, divide attention appropriately, and plan and execute a smooth recovery."], ["S4", "Use bank angle between 30° and 45° to maintain positive load factors during the descent."], ["S5", "Maintain appropriate airspeed +0/-10 knots, and level off at a specified altitude ±100 feet."], ["S6", "Complete the appropriate checklist(s)."], ["S7", "Make radio calls as appropriate."], ["S8", "Use single-pilot resource management (SRM) or crew resource management (CRM), as appropriate."]],
  "IX.B":    [["K1", "Immediate action items and emergency procedures."], ["K2", "Airspeed, including:", [["a", "Importance of best glide speed and its relationship to distance"], ["b", "Difference between best glide speed and minimum sink speed"], ["c", "Effects of wind on glide distance"]]], ["K3", "Effects of atmospheric conditions on emergency approach and landing."], ["K4", "A stabilized approach, including energy management concepts."], ["K5", "Emergency Locator Transmitters (ELTs) and other emergency locating devices."], ["K6", "Air traffic control (ATC) services to aircraft in distress."], ["R1", "Altitude, wind, terrain, obstructions, gliding distance, and available landing distance considerations."], ["R2", "Following or changing the planned flightpath to the selected landing area."], ["R3", "Collision hazards."], ["R4", "Configuring the airplane."], ["R5", "Low altitude maneuvering, including stall, spin, or controlled flight into terrain (CFIT)."], ["R6", "Distractions, task prioritization, loss of situational awareness, or disorientation."], ["S1", "Establish and maintain the recommended best glide airspeed, ±10 knots."], ["S2", "Configure the airplane in accordance with the Pilot's Operating Handbook (POH)\\Airplane Flight Manual (AFM) and existing conditions."], ["S3", "Select a suitable landing area considering altitude, wind, terrain, obstructions, and available glide distance."], ["S4", "Plan and follow a flightpath to the selected landing area considering altitude, wind, terrain, and obstructions."], ["S5", "Prepare for landing as specified by the evaluator."], ["S6", "Complete the appropriate checklist(s)."]],
  "IX.C":    [["K1", "Causes of partial or complete power loss related to the specific type of powerplant(s).", [["a", "[Archived]"], ["b", "[Archived]"], ["c", "[Archived]"], ["d", "[Archived]"]]], ["K2", "System and equipment malfunctions specific to the aircraft, including:", [["a", "Electrical malfunction"], ["b", "Vacuum/pressure and associated flight instrument malfunctions"], ["c", "Pitot-static system malfunction"], ["d", "Electronic flight deck display malfunction"], ["e", "Landing gear or flap malfunction"], ["f", "Inoperative trim"]]], ["K3", "Causes and remedies for smoke or fire onboard the aircraft."], ["K4", "Any other system specific to the aircraft (e.g., supplemental oxygen, deicing)."], ["K5", "Inadvertent door or window opening."], ["R1", "Checklist usage for a system or equipment malfunction."], ["R2", "Distractions, task prioritization, loss of situational awareness, or disorientation."], ["R3", "Undesired aircraft state."], ["R4", "Startle response."], ["S1", "Determine appropriate action for simulated emergencies specified by the evaluator, from at least three of the elements or sub-elements listed in K1 through K5."], ["S2", "Complete the appropriate checklist(s)."]],
  "IX.D":    [["K1", "Emergency Locator Transmitter (ELT) operations, limitations, and testing requirements."], ["K2", "Fire extinguisher operations and limitations."], ["K3", "Emergency equipment and survival gear needed for:", [["a", "Climate extremes (hot/cold)"], ["b", "Mountainous terrain"], ["c", "Overwater operations"]]], ["K4", "When to deploy a ballistic parachute and associated passenger briefings, if equipped."], ["K5", "When to activate an emergency auto-land system and brief passengers, if equipped."], ["R1", "Survival gear (water, clothing, shelter) for 48 to 72 hours."], ["R2", "Use of a ballistic parachute system."], ["R3", "Use of an emergency auto-land system, if installed."], ["S1", "Identify appropriate equipment and personal gear."], ["S2", "Brief passengers on proper use of on-board emergency equipment and survival gear."], ["S3", "Simulate ballistic parachute deployment procedures, if equipped."]],
  "XI.A":    [["K1", "Physiological aspects of vision related to night flying."], ["K2", "Lighting systems identifying airports, runways, taxiways and obstructions, as well as pilot controlled lighting."], ["K3", "Airplane equipment and lighting requirements for night operations."], ["K4", "Personal equipment essential for night flight."], ["K5", "Night orientation, navigation, chart reading techniques and methods for maintaining night vision effectiveness."], ["K6", "Night taxi operations."], ["K7", "Interpretation of traffic position and direction based solely on position lights."], ["K8", "Visual illusions at night."], ["R1", "Collision hazards."], ["R2", "Distractions, task prioritization, loss of situational awareness, or disorientation."], ["R3", "Effect of visual illusions and night adaptation during all phases of night flying."], ["R4", "Runway incursion."], ["R5", "Night currency versus proficiency."], ["R6", "Weather considerations specific to night operations."], ["R7", "Inoperative equipment."]],
  "XII.A":   [["K1", "Airplane shutdown, securing, and postflight inspection."], ["K2", "Documenting in-flight/postflight discrepancies."], ["R1", "Activities and distractions."], ["R2", "[Archived]"], ["R3", "Airport specific security procedures."], ["R4", "Disembarking passengers safely on the ramp and monitoring passenger movement while on the ramp."], ["S1", "[Archived]"], ["S2", "Park in an appropriate area, considering the safety of nearby persons and property."], ["S3", "Complete the appropriate checklist(s)."], ["S4", "Conduct a postflight inspection and document discrepancies and servicing requirements, if any."], ["S5", "Secure the airplane."]]
};

const ACS = [
  {rn:'I', title:'Preflight Preparation', ground:true, tasks:[
    {l:'A', t:'Pilot Qualifications'}, {l:'B', t:'Airworthiness Requirements'},
    {l:'C', t:'Weather Information'}, {l:'D', t:'Cross-Country Flight Planning'},
    {l:'E', t:'National Airspace System'}, {l:'F', t:'Performance and Limitations'},
    {l:'G', t:'Operation of Systems'}, {l:'H', t:'Human Factors'}]},
  {rn:'II', title:'Preflight Procedures', tasks:[
    {l:'A', t:'Preflight Assessment'}, {l:'B', t:'Flight Deck Management'},
    {l:'C', t:'Engine Starting'}, {l:'D', t:'Taxiing'}, {l:'F', t:'Before Takeoff Check'}]},
  {rn:'III', title:'Airport Operations', tasks:[
    {l:'A', t:'Communications, Light Signals, and Runway Lighting Systems', oral:true},
    {l:'B', t:'Traffic Patterns', oral:true}]},
  {rn:'IV', title:'Takeoffs, Landings, and Go-Arounds', tasks:[
    {l:'A', t:'Normal Takeoff and Climb'}, {l:'B', t:'Normal Approach and Landing'},
    {l:'C', t:'Soft-Field Takeoff and Climb'}, {l:'D', t:'Soft-Field Approach and Landing'},
    {l:'E', t:'Short-Field Takeoff and Maximum Performance Climb'}, {l:'F', t:'Short-Field Approach and Landing'},
    {l:'M', t:'Forward Slip to a Landing'}, {l:'N', t:'Go-Around / Rejected Landing'}]},
  {rn:'V', title:'Performance and Ground Reference Maneuvers', tasks:[
    {l:'A', t:'Steep Turns'}, {l:'B', t:'Ground Reference Maneuvers'}]},
  {rn:'VI', title:'Navigation', tasks:[
    {l:'A', t:'Pilotage and Dead Reckoning'}, {l:'B', t:'Navigation Systems and Radar Services', oral:true},
    {l:'C', t:'Diversion'}, {l:'D', t:'Lost Procedures'}]},
  {rn:'VII', title:'Slow Flight and Stalls', tasks:[
    {l:'A', t:'Maneuvering During Slow Flight'}, {l:'B', t:'Power-Off Stalls'},
    {l:'C', t:'Power-On Stalls'}, {l:'D', t:'Spin Awareness', oral:true}]},
  {rn:'VIII', title:'Basic Instrument Maneuvers', tasks:[
    {l:'A', t:'Straight-and-Level Flight'}, {l:'B', t:'Constant Airspeed Climbs'},
    {l:'C', t:'Constant Airspeed Descents'}, {l:'D', t:'Turns to Headings'},
    {l:'E', t:'Recovery from Unusual Flight Attitudes'},
    {l:'F', t:'Radio Communications, Navigation Systems/Facilities, and Radar Services'}]},
  {rn:'IX', title:'Emergency Operations', tasks:[
    {l:'A', t:'Emergency Descent'}, {l:'B', t:'Emergency Approach and Landing (Simulated)'},
    {l:'C', t:'Systems and Equipment Malfunctions', oral:true},
    {l:'D', t:'Emergency Equipment and Survival Gear', oral:true}]},
  {rn:'XI', title:'Night Operations', tasks:[{l:'A', t:'Night Operations', oral:true}]},
  {rn:'XII', title:'Postflight Procedures', tasks:[{l:'A', t:'After Landing, Parking, and Securing'}]}
];
const ACS_INDEX = {};
ACS.forEach(a => a.tasks.forEach(t => { ACS_INDEX[a.rn+'.'+t.l] = {area:a.rn, areaTitle:a.title, l:t.l, t:t.t}; }));
function acsSections(){
  return ACS.map(a => ({
    id:'acs'+a.rn, title:'Area '+a.rn+' — '+a.title, kind:a.ground?'ground':'flight', acs:a.rn,
    items: a.tasks.map(t => ({
      type:'acstask', key:a.rn+'.'+t.l, acs:a.rn+'.'+t.l, oral:!!(t.oral||a.ground),
      label:a.rn+'.'+t.l+' — '+t.t, els: ACS_EL[a.rn+'.'+t.l] || []
    }))
  }));
}
/* a task with no element list would be a task a CI can't actually grade */
ACS.forEach(a => a.tasks.forEach(t => {
  if (!(ACS_EL[a.rn+'.'+t.l]||[]).length) console.error('ePOA: no ACS elements for '+a.rn+'.'+t.l);
}));
const elId = (task, code) => 'PA.'+task+'.'+code;
const taskOfEl = id => { const p = String(id).split('.'); return p.length>3 ? p[1]+'.'+p[2] : ''; };
const P10 = {
  id:'p10', code:'Stage 1 · Phase 10', name:'Final', scenarioNo:'', cert:'Private Pilot 141',
  meta:'Est. 12 hours — 8 flight, 4 ground', scale:'123', isFinal:true,
  sections:[
    prePhase({recording:true, openBook:true, scale:true}),
    adminChecks({ktResult:true, akt:true, endorsements:[
      'TSA endorsement','Pre-solo knowledge test endorsement','Pre-solo flight training endorsement',
      'Solo 90-day endorsement (current)','Cross-country training endorsement',
      'Cross-country endorsement (for each cross-country)','Solo takeoffs and landings within 25 NM (KELP)']}),
    preTest(),
    {id:'scn', title:'Scenario & Setup', kind:'scenario',
      scenario:['You’re a private pilot! Now your best friend from flight school (still a student pilot) would like a ride up to KONM to go visit his cousin. He will pay you whatever you think is fair.','Excitement fills your heart as this will be your inaugural cross-country flight as a private pilot, and you must thoroughly prepare for the journey ahead. Now, strategize your cross-country flight plan, including a refueling stop, and ensure you are equipped to answer all the necessary questions for flying into KONM.'],
      items:[
        X('Assignment', 'All questions and scenarios should be geared to understanding the applicant’s knowledge as the holder of a private pilot certificate.\nUnless otherwise indicated by the CI before the phase check, the SP should prepare a nav log and flight plan for a cross-country flight from KDNA to KONM.\nEstimated 12 hours total — 8 hours flight, 4 hours ground. It is not required to fly the entire cross-country; after reaching a few waypoints the SP should divert to continue with the other tasks in the interest of time and efficiency.'),
        T('Compensation / operating limitations', 'Discuss what the applicant may and may not accept from the passenger as a private pilot.')
      ]},
    {id:'ktd', title:'Knowledge Test Deficiencies', kind:'ktd',
      lead:'Paste the codes from the applicant’s airman knowledge test report. Each one is matched to its ACS task and flagged there as required questioning.', items:[]}
  ].concat(acsSections())
};

const POAS = [P0, P2, P5, P8, P10];

/* assign stable ids — keyed items keep their key so inserting one never
   renumbers the items already recorded against an id */
POAS.forEach(p => p.sections.forEach(s => {
  let n = 0;
  /* copy first: several phases share the same task objects (preflight
     inspection, safety briefing...), and without a copy the last phase to be
     numbered would steal the id out from under the earlier ones */
  s.items = s.items.map(it => {
    const c = Object.assign({}, it);
    c.id = p.id+'.'+s.id+'.'+(c.key ? c.key : (n++));
    return c;
  });
}));



(function(){
'use strict';

/* ===================== helpers ===================== */
const $ = (s,r)=>(r||document).querySelector(s);
const $$ = (s,r)=>Array.from((r||document).querySelectorAll(s));
const esc = s => String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const nl2br = s => esc(s).replace(/\n/g,'<br>');
const p2 = n => String(n).padStart(2,'0');
const hms = ms => { ms=Math.max(0,ms|0); const s=Math.floor(ms/1000); return p2(Math.floor(s/3600))+':'+p2(Math.floor(s/60)%60)+':'+p2(s%60); };
const mmss = ms => { ms=Math.max(0,ms|0); const s=Math.floor(ms/1000); return Math.floor(s/60)+':'+p2(s%60); };
const dur = ms => { const m=Math.round(ms/60000); return m<60 ? m+' min' : Math.floor(m/60)+' h '+(m%60)+' min'; };
const uid = () => Date.now().toString(36)+Math.random().toString(36).slice(2,7);
const today = () => { const d=new Date(); return d.getFullYear()+'-'+p2(d.getMonth()+1)+'-'+p2(d.getDate()); };
const GL = {3:'Pass', 2:'Minor', 1:'Retest'};
const PAUSE_LIMIT = 5*60*1000;
const SEG_MS = 5*60*1000;

/* ===================== state ===================== */
const St = {
  view:'home', sec:0, s:null, list:[], loaded:false,
  db:null, assets:null, downloads:null, user:null,
  me:{id:null, name:''}, writable:null, note:'', modal:null, unsub:null,
  openNotes:{}, openGrp:{}, _ktm:{}, _kte:{}
};
const LocalAudio = {};   /* seq -> Blob, when assets storage is unavailable */

/* ===================== storage ===================== */
function lsGet(){ try{ return JSON.parse(localStorage.getItem('epoa.sessions')||'{}'); }catch(e){ return {}; } }
function lsPut(s){ try{ const m=lsGet(); m[s.id]=s; localStorage.setItem('epoa.sessions', JSON.stringify(m)); }catch(e){} }

/* ---- offline segment queue (IndexedDB) ----
   Every segment is persisted to IDB the instant it lands, so a refresh,
   crash or offline stretch can never lose audio. Uploads retry in the
   background; the queue drains on boot and whenever the network returns. */
let _idbP = null;
function idbOpen(){
  if (_idbP) return _idbP;
  _idbP = new Promise((res, rej)=>{
    const rq = indexedDB.open('epoa.audio', 1);
    rq.onupgradeneeded = () => rq.result.createObjectStore('segs', { keyPath: 'key' });
    rq.onsuccess = () => res(rq.result);
    rq.onerror = () => rej(rq.error);
  });
  return _idbP;
}
function idbTx(mode, fn){
  return idbOpen().then(db => new Promise((res, rej)=>{
    const tx = db.transaction('segs', mode);
    const rq = fn(tx.objectStore('segs'));
    tx.oncomplete = () => res(rq && rq.result);
    tx.onerror = () => rej(tx.error);
  }));
}
const idbPut    = (rec)  => idbTx('readwrite', st => st.put(rec));
const idbDelete = (key)  => idbTx('readwrite', st => st.delete(key));
const idbAll    = ()     => idbTx('readonly',  st => st.getAll());

let _pendingBanner = null;
function pendingBanner(n){
  if (n > 0){
    if (!_pendingBanner){
      _pendingBanner = document.createElement('div');
      _pendingBanner.style.cssText = 'position:fixed;left:0;right:0;bottom:0;z-index:99;padding:9px 14px;background:#7a1f22;color:#fff;font:600 13px sans-serif;text-align:center;';
      document.body.appendChild(_pendingBanner);
    }
    _pendingBanner.textContent = n + ' recording segment' + (n===1?'':'s') + ' not yet uploaded — they will retry automatically.';
    _pendingBanner.hidden = false;
  } else if (_pendingBanner){ _pendingBanner.hidden = true; }
}

/* Try to upload every queued segment; drain as the network allows. */
let _retrying = false;
async function retryPending(){
  if (_retrying) return; _retrying = true;
  try {
    const rows = await idbAll();
    pendingBanner(rows.length);
    for (const rec of rows){
      try {
        const r = await fetch('/api/epoa/upload', {
          method:'POST', credentials:'include',
          headers:{'Content-Type':rec.mime, 'x-session-id':rec.sessionId, 'x-kind':'seg', 'x-seq':String(rec.seq)},
          body: rec.blob
        });
        if (!r.ok) break; /* server-side problem — stop, try later */
        await idbDelete(rec.key);
        /* the server stamps the Firestore doc; mirror it on the live session too,
           so a later save() of St.s doesn't clobber the stamp with a stale row */
        const s = (St.s && St.s.id===rec.sessionId) ? St.s : St.list.find(x=>x.id===rec.sessionId);
        const row = s && s.audio && s.audio.find(a=>a.seq===rec.seq && !a.uploaded);
        if (row){ row.uploaded = true; row.ext = (rec.mime.indexOf('mp4')>-1?'mp4':'webm'); delete row.failed; lsPut(s); }
        pendingBanner((await idbAll()).length);
      } catch(e){ break; } /* offline — stop, try later */
    }
    /* recount even after a break so a finished queue hides the banner */
    pendingBanner((await idbAll()).length);
  } finally { _retrying = false; }
}
window.addEventListener('online', retryPending);

let saveTimer=null, saving=false;
function save(now){
  if (!St.s) return;
  St.s.updatedAt = new Date().toISOString();
  lsPut(St.s);
  clearTimeout(saveTimer);
  const go = async () => {
    if (saving || !St.s || St.s.status==='draft' || !Api.url()) return;
    saving = true;
    const snap = JSON.parse(JSON.stringify(St.s));
    try { await Api.call('save', {session:snap}); Api.ok = true; St.pending = 0; }
    catch(e){
      Api.ok = false;
      St.pending = (St.pending||0)+1;
      if (e && e.code==='bad_pin'){ Api.setPin(''); St.needPin = true; render(); }
      else setTimeout(()=>{ saving=false; save(); }, 6000);
    }
    saving = false;
  };
  if (now) go(); else saveTimer = setTimeout(go, 800);
}

/* ===================== POA helpers ===================== */
const poaById = id => POAS.filter(p=>p.id===id)[0];
function sectionsFor(s){ return poaById(s.poa).sections; }

/* ---- knowledge test codes ---- */
function parseKT(text){
  const out=[], seen={};
  const push = (area, task, el) => {
    area=area.toUpperCase(); task=task.toUpperCase(); el=(el||'').toUpperCase().replace(/\s+/g,'');
    const code = 'PA.'+area+'.'+task+(el?'.'+el:'');
    if (seen[code]) return;
    seen[code]=true; out.push({k:uid(), code, area, task, el});
  };
  let m;
  const withEl = /(?:PA\.)?\b([IVX]+)\.([A-N])\.([KRS]\s?\d+[a-z]?)/gi;
  while ((m = withEl.exec(text))) push(m[1], m[2], m[3]);
  const bare = /(?:PA\.)?\b([IVX]+)\.([A-N])\b(?!\s*\.\s*[KRS])/gi;
  while ((m = bare.exec(text))){
    const tk = m[1].toUpperCase()+'.'+m[2].toUpperCase();
    if (!out.some(r => r.area+'.'+r.task === tk)) push(m[1], m[2], '');
  }
  return out;
}
function ktMap(s){
  const m = {};
  (s.ktd||[]).forEach(r => {
    const tk = (r.area||'')+'.'+(r.task||'');
    (m[tk] = m[tk] || []).push(r);
  });
  return m;
}
const ktUnmatched = s => (s.ktd||[]).filter(r => !ACS_INDEX[(r.area||'')+'.'+(r.task||'')]);
const ktCovered = s => (s.ktd||[]).filter(r => (s.ktAsked||{})[r.code]).length;
function secKtPending(s, sec){
  let n = 0;
  const m = ktMap(s);
  sec.items.forEach(it => { if (it.acs) (m[it.acs]||[]).forEach(r => { if (!(s.ktAsked||{})[r.code]) n++; }); });
  return n;
}
/* the codes on the knowledge test report point at one element each: PA.I.B.K1,
   or PA.I.B.K1a which belongs to K1 */
function ktElements(s){
  const out = {};
  (s.ktd||[]).forEach(r => {
    const m = /^([KRS]\d+)/.exec(r.el||'');
    if (!m) return;
    const id = elId(r.area+'.'+r.task, m[1]);
    (out[id] = out[id] || []).push(r);
  });
  return out;
}
const tasksOf = s => { let a=[]; sectionsFor(s).forEach(x=>x.items.forEach(i=>{ if(i.type==='task') a.push(i); })); return a; };

/* Everything gradable in this phase check, flattened. On the final phase that
   is every ACS knowledge, risk management and skill element; elsewhere it is
   the tasks themselves. */
function gradables(s){
  const out = [];
  sectionsFor(s).forEach(sec => sec.items.forEach(it => {
    if (it.type === 'task') out.push({id:it.id, label:it.label, sec:sec.title});
    else if (it.type === 'acstask') (it.els||[]).forEach(e => out.push({
      id: elId(it.acs, e[0]), code: it.acs+'.'+e[0], kind: e[0][0],
      label: it.acs+'.'+e[0]+' — '+e[1], task: it.label, sec: sec.title
    }));
  }));
  return out;
}
const elsOf = it => (it.els||[]).map(e => elId(it.acs, e[0]));
/* worst grade wins: any 1 makes the task a 1 */
function rollup(s, it){
  const g = elsOf(it).map(id => s.grades[id]).filter(Boolean);
  if (!g.length) return 0;
  return Math.min.apply(null, g);
}
function itemCounts(s, it){
  const ids = elsOf(it);
  return {done: ids.filter(id=>s.grades[id]).length, total: ids.length};
}
function secDone(s, sec){
  const t = sec.items.filter(i=>i.type==='task');
  const a = sec.items.filter(i=>i.type==='acstask');
  const c = sec.items.filter(i=>i.type==='check'||i.type==='qrcheck');
  const tg = t.every(i => s.grades[i.id]);
  const ag = a.every(i => { const n = itemCounts(s,i); return n.done === n.total; });
  const cc = c.every(i => s.checks[i.id]);
  if (secKtPending(s, sec)) return false;
  return (t.length||a.length||c.length) ? (tg && ag && cc) : true;
}
function progress(s){
  const t = gradables(s);
  const done = t.filter(i=>s.grades[i.id]).length;
  return {done, total:t.length, pct: t.length? Math.round(done/t.length*100):0};
}

/* ===================== recorder ===================== */
const Rec = {
  stream:null, mr:null, chunks:[], mime:'', seq:0, state:'off',
  segStart:0, restart:false, rotate:null, pauseAt:0, recMs:0
};
function pickMime(){
  const c = ['audio/webm;codecs=opus','audio/webm','audio/mp4','audio/ogg;codecs=opus'];
  if (typeof MediaRecorder === 'undefined') return '';
  for (const m of c) { try { if (MediaRecorder.isTypeSupported(m)) return m; } catch(e){} }
  return '';
}
function assetType(mime){
  /* the asset store accepts container types, not audio/* — an audio-only
     webm/mp4 file is a valid container and plays back fine. */
  if (mime.indexOf('mp4')>-1) return 'video/mp4';
  return 'video/webm';
}
async function recStart(){
  if (Rec.state !== 'off') return true;
  Rec.mime = pickMime();
  if (!Rec.mime || !navigator.mediaDevices || !navigator.mediaDevices.getUserMedia){
    logEv('audio_unavailable','This browser/view cannot record audio'); return false;
  }
  try { Rec.stream = await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:true, noiseSuppression:true}}); }
  catch(e){ logEv('audio_blocked','Microphone permission denied or unavailable'); return false; }
  Rec.state='rec'; beginSeg(); return true;
}
function beginSeg(){
  Rec.chunks=[]; Rec.segStart=Date.now();
  try {
    Rec.mr = new MediaRecorder(Rec.stream, {mimeType:Rec.mime, audioBitsPerSecond:24000});
  } catch(e){
    try { Rec.mr = new MediaRecorder(Rec.stream); } catch(e2){ logEv('audio_unavailable','Recorder failed to start'); Rec.state='off'; return; }
  }
  Rec.mr.ondataavailable = e => { if (e.data && e.data.size) Rec.chunks.push(e.data); };
  Rec.mr.onstop = () => {
    const blob = new Blob(Rec.chunks, {type:Rec.mime}); Rec.chunks=[];
    const ms = Date.now()-Rec.segStart; Rec.recMs += ms;
    if (Rec.restart && Rec.state==='rec') beginSeg();
    if (blob.size > 1000) storeSeg(blob, ms);
  };
  Rec.mr.start(2000);
  clearTimeout(Rec.rotate);
  Rec.rotate = setTimeout(()=>{ if (Rec.state==='rec') endSeg(true); }, SEG_MS);
}
function endSeg(restart){
  clearTimeout(Rec.rotate); Rec.restart = !!restart;
  try { if (Rec.mr && Rec.mr.state !== 'inactive') Rec.mr.stop(); } catch(e){}
}
async function storeSeg(blob, ms){
  const seq = ++Rec.seq;
  const row = {seq, startedAt:new Date(Date.now()-ms).toISOString(), ms, bytes:blob.size};
  LocalAudio[seq] = blob;
  const mime = (Rec.mime.indexOf('mp4')>-1 ? 'audio/mp4' : 'audio/webm');
  /* persist first — a refresh/crash/offline stretch can never lose audio */
  idbPut({ key: St.s.id+':'+seq, sessionId: St.s.id, seq, blob, mime }).catch(()=>{});
  try {
    const r = await fetch('/api/epoa/upload', {
      method:'POST', credentials:'include',
      headers:{'Content-Type':mime, 'x-session-id':St.s.id, 'x-kind':'seg', 'x-seq':String(seq)},
      body: blob
    });
    if (!r.ok){ const j = await r.json().catch(()=>({})); throw {code: j.error || ('http_'+r.status)}; }
    row.uploaded = true;
    row.ext = (mime.indexOf('mp4')>-1 ? 'mp4' : 'webm'); /* must match the stored object name (seg-N.mp4) */
    idbDelete(St.s.id+':'+seq).then(()=>idbAll().then(rows=>pendingBanner(rows.length))).catch(()=>{});
  } catch(e){
    row.failed = (e && e.code) || 'upload_error';
    flash('Segment '+seq+' did not upload ('+row.failed+'). It is saved on this device and will retry automatically.','warn');
    idbAll().then(rows=>pendingBanner(rows.length)).catch(()=>{});
  }
  St.s.audio.push(row); save(true);
  if (St.view==='done') render(); else if (St.view==='run') patchBar();
}
function recPause(){
  if (Rec.state!=='rec') return;
  Rec.state='paused'; Rec.pauseAt=Date.now(); endSeg(false);
  logEv('pause','Ground portion paused — 5:00 limit running');
  render();
}
function recResume(auto){
  if (Rec.state!=='paused') return;
  const held = Date.now()-Rec.pauseAt;
  Rec.state='rec'; Rec.pauseAt=0;
  logEv(auto?'auto_resume':'resume', (auto?'Auto-resumed at the 5:00 limit':'Resumed')+' after '+mmss(held));
  if (auto) St.s.autoResumes = (St.s.autoResumes||0)+1;
  beginSeg(); render();
}
function recStopAll(reason){
  if (Rec.state==='off') return;
  const wasPaused = Rec.state==='paused';
  Rec.state='off'; clearTimeout(Rec.rotate);
  if (!wasPaused) endSeg(false);
  try { if (Rec.stream) Rec.stream.getTracks().forEach(t=>t.stop()); } catch(e){}
  Rec.stream=null;
  logEv('ground_end', reason||'Ground portion recording ended');
}
function logEv(type, detail){
  if (!St.s) return;
  St.s.events.push({t:new Date().toISOString(), type, detail:detail||''});
  save();
}

/* ===================== device check ===================== */
const Chk = {mic:'unknown', label:'', err:'', perm:'', level:0, testing:false, raf:null, ac:null, stream:null};
function useCap(n){
  try { return (window.claude && window.claude.use) ? window.claude.use(n) : Promise.resolve(null); }
  catch(e){ return Promise.resolve(null); }
}
function micPassed(){ try { return localStorage.getItem('epoa.micok')==='1'; } catch(e){ return false; } }
function crow(state, ic, title, body){
  return '<div class="crow '+state+'"><span class="ic">'+ic+'</span><div class="bd"><b>'+title+'</b>'+body+'</div></div>';
}
const UNBLOCK = {
  chrome:['Click the microphone or lock icon at the left of the address bar.','Set Microphone to Allow.','Reload the page and run the check again.'],
  safari:['In Safari, open Settings → Websites → Microphone and set claude.ai to Allow.','On iPad, tap the <b>aA</b> icon in the address bar → Website Settings → Microphone → Allow.','Reload the page and run the check again.'],
  mac:['Open System Settings → Privacy &amp; Security → Microphone.','Turn the microphone on for Claude (or your browser).','Reopen this page and run the check again.']
};
function deviceCheckHTML(){
  const ua = navigator.userAgent||'';
  const isSafari = /Safari/.test(ua) && !/Chrome|Chromium|Edg/.test(ua);
  const steps = isSafari ? UNBLOCK.safari : UNBLOCK.chrome;
  const supported = typeof MediaRecorder !== 'undefined' && !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia);

  let mic;
  if (!supported){
    mic = crow('bad','!','Microphone — not supported here',
      '<p>This browser cannot record audio. Use Chrome, Edge or Safari, or open the app in the Claude desktop app.</p>');
  } else if (Chk.mic==='ok'){
    mic = crow('ok','✓','Microphone — working',
      '<p>'+(Chk.label? 'Using <b>'+esc(Chk.label)+'</b>. ':'')+'Speak normally and watch the bar move. Permission is remembered on this device.</p>'+
      '<div class="meter"><i id="lvl" style="width:'+Math.round(Chk.level*100)+'%"></i></div>'+
      '<div class="row" style="margin-top:9px"><button class="btn sm" data-act="testmic">Test again</button></div>');
  } else if (Chk.mic==='denied'){
    mic = crow('bad','!','Microphone — blocked',
      '<p>The browser is refusing access. To unblock:</p><ol><li>'+steps.join('</li><li>')+'</li></ol>'+
      '<div class="row" style="margin-top:9px"><button class="btn sm" data-act="testmic">Try again</button></div>');
  } else if (Chk.mic==='framed'){
    mic = crow('bad','!','Microphone — this window is not allowed to use it',
      '<p>The panel this page is open in is not permitting microphone access. Open the app in its own browser tab — use the share or open-in-browser control, or paste the link into Chrome or Safari — then run the check again.</p>'+
      '<div class="row" style="margin-top:9px"><button class="btn sm" data-act="testmic">Try again</button></div>');
  } else if (Chk.mic==='nomic'){
    mic = crow('bad','!','Microphone — none found',
      '<p>No input device is available. Plug in a headset or check that the device has a microphone, then try again.</p>'+
      '<div class="row" style="margin-top:9px"><button class="btn sm" data-act="testmic">Try again</button></div>');
  } else if (Chk.mic==='busy'){
    mic = crow('bad','!','Microphone — in use by another app',
      '<p>Close anything else using the microphone (a meeting, a voice memo, another tab) and try again.</p>'+
      '<div class="row" style="margin-top:9px"><button class="btn sm" data-act="testmic">Try again</button></div>');
  } else if (Chk.testing){
    mic = crow('warn','·','Microphone — waiting for permission',
      '<p>Your browser is asking to use the microphone. Choose <b>Allow</b>. On a phone or tablet the prompt appears at the top of the screen.</p>'+
      '<div class="meter"><i id="lvl"></i></div>');
  } else {
    mic = crow(micPassed()?'ok':'warn', micPassed()?'✓':'1',
      'Microphone — '+(micPassed()?'allowed on this device':'not tested yet'),
      '<p>'+(micPassed()
        ? 'This device has already granted access. Test it again if you have changed headsets.'
        : 'Press the button and choose <b>Allow</b> when the browser asks. Do this once per device — it is remembered afterwards.')+'</p>'+
      '<div class="row" style="margin-top:9px"><button class="btn sm rec" data-act="testmic">Test microphone</button></div>');
  }

  const fmt = pickMime();
  const nameRow = St.me.name
    ? crow('ok','✓','Check instructor — '+esc(St.me.name),
        '<p>Your name goes on every record you run from this device.</p>'+
        '<div class="row" style="margin-top:9px"><button class="btn sm" data-act="setname">Change name</button></div>')
    : crow('warn','2','Check instructor — not set',
        '<div class="row" style="margin-top:9px"><input class="f" id="ci-name" placeholder="Your name" style="max-width:220px">'+
        '<button class="btn sm" data-act="setname">Save</button></div>');
  let srv;
  if (!Api.url()){
    srv = crow('bad','!','Records — no destination configured',
      '<p>This copy of the app has no link to the school’s records sheet. Send Tomas the address of this page.</p>'+
      '<div class="row" style="margin-top:9px"><input class="f" id="api-url" placeholder="Paste the web app URL" style="max-width:320px">'+
      '<button class="btn sm" data-act="setapi">Save</button></div>');
  } else if (!Api.pin()){
    srv = crow('warn','3','Records — access code needed',
      '<p>Enter the code Tomas gave you. Once per device.</p>'+
      '<div class="row" style="margin-top:9px"><input class="f" id="api-pin" placeholder="Access code" style="max-width:200px">'+
      '<button class="btn sm" data-act="setpin">Save</button></div>');
  } else if (Api.ok){
    srv = crow('ok','✓','Records — connected',
      '<p>Phase checks save to the school’s sheet and ground audio uploads to the school’s Drive folder.'+
      (St.pending? ' <b>'+St.pending+' change(s) not yet saved — retrying.</b>':'')+'</p>'+
      '<div class="row" style="margin-top:9px"><button class="btn sm" data-act="ping">Re-test</button></div>');
  } else {
    srv = crow('bad','!','Records — cannot reach the school’s sheet',
      '<p>'+esc(Api.err||'No answer from the records service.')+' Work can continue: everything is kept in this browser and retried. Do not clear your history before it reconnects.</p>'+
      '<div class="row" style="margin-top:9px"><button class="btn sm" data-act="ping">Re-test</button>'+
      '<button class="btn sm ghost" data-act="setpin">Re-enter code</button></div>');
  }
  const pdf = crow('ok','✓','PDF export — ready','<p>The debrief screen downloads a signed-format POA to file with the applicant’s records.</p>');
  const rec = nameRow, log = srv;

  return '<div class="card" id="dchk"><span class="eyebrow">Device check</span>'+
    '<p style="color:var(--text-2); font-size:13.5px; margin:6px 0 12px">Run this once on every device you use for phase checks — it takes about fifteen seconds.</p>'+
    mic + rec + log + pdf +
    (fmt? '<div class="mini" style="margin-top:10px">audio format '+esc(fmt.split(';')[0])+' · 24 kbps · ~11 MB per hour</div>':'')+
  '</div>';
}
function pinField(){
  return '<span class="row" style="margin-top:8px"><input class="f" id="api-pin" placeholder="Access code" style="max-width:190px">'+
    '<button class="btn sm" data-act="setpin">Save code</button></span>';
}
function renderChk(){ const n = $('#dchk'); if (n) n.outerHTML = deviceCheckHTML(); }
async function testMic(){
  if (Chk.testing) return;
  stopMeter();
  Chk.testing = true; Chk.mic='asking'; Chk.err=''; renderChk();
  let stream;
  try { stream = await navigator.mediaDevices.getUserMedia({audio:true}); }
  catch(e){
    Chk.testing = false;
    const n = (e && e.name) || '';
    if (n==='NotAllowedError' || n==='SecurityError'){
      let st = '';
      try { if (navigator.permissions) st = (await navigator.permissions.query({name:'microphone'})).state; } catch(err){}
      Chk.mic = (st==='denied' || st==='prompt') ? (st==='denied' ? 'denied' : 'framed') : 'denied';
    }
    else if (n==='NotFoundError' || n==='OverconstrainedError') Chk.mic='nomic';
    else if (n==='NotReadableError' || n==='AbortError') Chk.mic='busy';
    else Chk.mic='denied';
    renderChk(); return;
  }
  Chk.testing = false; Chk.mic='ok'; Chk.stream = stream;
  try { const t = stream.getAudioTracks()[0]; Chk.label = (t && t.label) || ''; } catch(e){}
  try { localStorage.setItem('epoa.micok','1'); } catch(e){}
  renderChk();
  try {
    const AC = window.AudioContext || window.webkitAudioContext;
    Chk.ac = new AC();
    const src = Chk.ac.createMediaStreamSource(stream);
    const an = Chk.ac.createAnalyser(); an.fftSize = 1024;
    src.connect(an);
    const buf = new Uint8Array(an.fftSize);
    const started = Date.now();
    const tick = () => {
      an.getByteTimeDomainData(buf);
      let peak = 0;
      for (let i=0;i<buf.length;i++){ const v = Math.abs(buf[i]-128)/128; if (v>peak) peak=v; }
      Chk.level = Math.min(1, peak*2.2);
      const bar = $('#lvl'); if (bar) bar.style.width = Math.round(Chk.level*100)+'%';
      if (Date.now()-started < 12000) Chk.raf = requestAnimationFrame(tick); else stopMeter();
    };
    tick();
  } catch(e){ stopMeter(); }
}
function stopMeter(){
  if (Chk.raf) cancelAnimationFrame(Chk.raf);
  Chk.raf = null; Chk.level = 0;
  try { if (Chk.ac) Chk.ac.close(); } catch(e){}
  Chk.ac = null;
  try { if (Chk.stream) Chk.stream.getTracks().forEach(t=>t.stop()); } catch(e){}
  Chk.stream = null;
}
function helpHTML(){
  return '<details class="help"><summary>First time here? How a phase check runs</summary><div class="hb">'+
    '<h4>Before the applicant sits down</h4><ol>'+
    '<li>Run the device check above once on this device and allow the microphone.</li>'+
    '<li>Have the applicant scan the instructor-evaluation QR code on the first screen.</li>'+
    '<li>Open <b>New phase check</b>, pick the phase, fill in applicant, date, aircraft and your name.</li>'+
    '</ol>'+
    '<h4>Running it</h4><ul>'+
    '<li><b>Start event &amp; recording</b> starts the clock and the ground-portion audio together.</li>'+
    '<li>Grade every task 3 Pass / 2 Minor / 1 Retest and type notes as you go — they become the debrief.</li>'+
    '<li>A break uses <b>Pause</b>. Five minutes is the limit: at 5:00 the recording resumes by itself and the overrun is logged.</li>'+
    '<li><b>End ground</b> stops the audio when the oral is finished; the flight portion is not recorded.</li>'+
    '<li><b>End event</b> goes to the debrief — outcome, PDF, and notes to paste into Flight Schedule Pro.</li>'+
    '</ul>'+
    '<h4>On the final phase check</h4><p>Paste the codes off the applicant’s knowledge test report into the Knowledge Test Deficiencies screen. Each code is matched to its ACS task, flagged there, and ticked off as you ask it. An area will not show complete until every flagged question is asked.</p>'+
    '<h4>If something goes wrong</h4><ul>'+
    '<li>Audio will not start — run the device check; the event still runs and the timed log is still kept.</li>'+
    '<li>Page closed mid-check — reopen the app, find the event in the records list and press <b>Resume</b>. The clock keeps running; press <b>Resume recording</b> to restart audio.</li>'+
    '<li>Anything else — finish on paper and tell Tomas which event it was.</li>'+
    '</ul></div></details>';
}

/* ===================== ticker ===================== */
setInterval(()=>{
  if (!St.s || St.view!=='run') return;
  const c = $('#clock-val');
  if (c){ const sp = splitTimes(St.s); c.textContent = hms(St.s.groundEndedAt ? sp.flight : sp.ground); }
  if (Rec.state==='paused'){
    const left = PAUSE_LIMIT-(Date.now()-Rec.pauseAt);
    const p = $('#pausecd'); if (p) p.textContent = mmss(Math.max(0,left));
    const b = $('#pausebig'); if (b) b.textContent = mmss(Math.max(0,left));
    if (left<=0) recResume(true);
  }
}, 500);

/* ===================== session lifecycle ===================== */
function newSession(poaId){
  const poa = poaById(poaId);
  return {
    id:'s'+uid(), poa:poa.id, poaCode:poa.code, poaName:poa.name, cert:poa.cert,
    applicant:'', date:today(), aircraft:'', instructor:St.me.name||'', instructorId:null, recInstructor:'',
    status:'draft', startedAt:null, endedAt:null, groundEndedAt:null,
    outcome:'', debrief:'', grades:{}, notes:{}, checks:{}, qs:{}, ktd:[], ktAsked:{},
    events:[], audio:[], autoResumes:0, recMs:0, updatedAt:new Date().toISOString()
  };
}
async function startEvent(){
  const s = St.s;
  if (!s.applicant.trim()) { flash('Enter the applicant name before starting.','warn'); return; }
  s.status='active'; s.startedAt=new Date().toISOString();
  s.events.push({t:s.startedAt, type:'start', detail:'Event started — '+s.poaCode+' '+s.poaName});
  St.view='run'; St.sec=0; save(true); render();
  const ok = await recStart();
  if (!ok) flash('Audio recording could not start — the timed log is still running. Check that this view is allowed to use the microphone.','warn');
  render();
}
/* ground time is start → End ground; flight time is End ground → End event.
   Both are wall clock, so they include breaks; the audio total doesn't. */
function splitTimes(s){
  const t0 = s.startedAt ? new Date(s.startedAt).getTime() : 0;
  const tg = s.groundEndedAt ? new Date(s.groundEndedAt).getTime() : 0;
  const t1 = s.endedAt ? new Date(s.endedAt).getTime() : Date.now();
  const ground = t0 ? (tg ? tg - t0 : t1 - t0) : 0;
  const flight = (tg && s.endedAt) ? t1 - tg : (tg ? Date.now() - tg : 0);
  return {ground: Math.max(0, ground), flight: Math.max(0, flight), total: Math.max(0, t1 - t0)};
}
function endEvent(){
  const s = St.s;
  recStopAll('Ground recording stopped at end of event');
  s.groundEndedAt = s.groundEndedAt || new Date().toISOString();
  s.endedAt = new Date().toISOString();
  s.status = 'debrief';
  const sp = splitTimes(s);
  s.groundMs = sp.ground; s.flightMs = sp.flight;
  s.recMs = Rec.recMs;
  s.events.push({t:s.endedAt, type:'end', detail:'Event ended'});
  St.view='done'; save(true); render();
}
function finalize(){
  const s = St.s;
  if (!s.outcome){ flash('Select an outcome before finalizing.','warn'); return; }
  s.status='final'; s.finalizedAt=new Date().toISOString();
  s.events.push({t:s.finalizedAt, type:'finalized', detail:'Outcome: '+s.outcome});
  save(true); render();
  archivePDF(s).then(ok=>{
    if (!ok) flash('The signed report PDF was not archived — it will retry when you use Export PDF, or reconnect and finalize again.','warn');
  });
}

/* ===================== flash ===================== */
let flashTimer=null;
function flash(msg, kind){
  St.note = {msg, kind:kind||'info'};
  render();
  clearTimeout(flashTimer);
  flashTimer = setTimeout(()=>{ St.note=''; render(); }, 9000);
}

/* ===================== render: bar ===================== */
function patchBar(){ $('#bar').innerHTML = barHTML(); }
function barHTML(){
  const s = St.s;
  let right = '';
  if (St.view==='run' && s){
    const rec = Rec.state==='rec' ? '<span class="recpill on"><i class="dot"></i>Rec</span>'
      : Rec.state==='paused' ? '<span class="recpill hold"><i class="dot"></i>Hold <span id="pausecd">'+mmss(PAUSE_LIMIT-(Date.now()-Rec.pauseAt))+'</span></span>'
      : (s.groundEndedAt
          ? '<span class="recpill"><i class="dot"></i>Ground closed</span>'
          : '<span class="recpill"><i class="dot"></i>No audio</span>');
    const sp = splitTimes(s);
    right =
      (s.groundEndedAt
        ? '<div class="clock" style="opacity:.75"><small>Ground</small><span>'+hms(s.groundMs||sp.ground)+'</span></div>'+
          '<div class="clock"><small>Flight</small><span id="clock-val">'+hms(sp.flight)+'</span></div>'
        : '<div class="clock"><small>Ground</small><span id="clock-val">'+hms(sp.ground)+'</span></div>')+
      rec +
      (Rec.state==='rec' ? '<button class="btn sm" data-act="pause">Pause</button>' : '')+
      (Rec.state==='paused' ? '<button class="btn sm rec" data-act="resume">Resume</button>' : '')+
      (Rec.state==='off' && !s.groundEndedAt ? '<button class="btn sm rec" data-act="recstart">Resume recording</button>' : '')+
      (Rec.state!=='off' ? '<button class="btn sm" data-act="groundend">End ground</button>' : '')+
      '<button class="btn sm primary" data-act="endevent">End event</button>';
  } else if (St.view==='setup'){
    right = '<button class="btn sm ghost" data-act="home">Cancel</button>';
  } else if ((St.view==='done') && s){
    right = '<span class="chip">'+esc(s.status==='final'?'Finalized':'Debrief')+'</span><button class="btn sm ghost" data-act="home">All records</button>';
  } else {
    right = '<button class="btn sm primary" data-act="new">New phase check</button>';
  }
  return right;
}

/* ===================== render: ACS element ===================== */
const GRPS = [['K','Knowledge'], ['R','Risk management'], ['S','Skills']];
function elHTML(s, it, e){
  const id = elId(it.acs, e[0]);
  const g = s.grades[id], note = s.notes[id] || '';
  const kt = (St._kte || {})[id] || [];
  const subs = e[2] ? '<ul class="subs">'+e[2].map(x=>'<li><b>'+esc(x[0])+'.</b> '+esc(x[1])+'</li>').join('')+'</ul>' : '';
  const open = note || (St.openNotes && St.openNotes[id]);
  return '<div class="el'+(g?' g'+g:'')+(kt.length?' ktel':'')+'" id="e-'+id+'">'+
    '<div class="elb"><span class="elc">'+esc(e[0])+'</span>'+
      '<div class="elt">'+esc(e[1])+subs+
        (kt.length? '<div class="elkt">knowledge test: '+kt.map(r=>esc(r.code)).join(', ')+'</div>' : '')+
      '</div></div>'+
    '<div class="elg">'+[3,2,1].map(n=>
      '<button class="gb" data-act="grade" data-item="'+id+'" data-g="'+n+'" aria-pressed="'+(g===n?'true':'false')+'" title="'+GL[n]+'">'+n+'</button>').join('')+
      '<button class="btn sm ghost nb" data-act="elnote" data-id="'+id+'">'+(note?'note ✎':'+ comment')+'</button>'+
    '</div>'+
    (open? '<textarea class="note elnote" data-note="'+id+'" rows="1" placeholder="Comment on '+esc(it.acs+'.'+e[0])+'…">'+esc(note)+'</textarea>' : '')+
  '</div>';
}
function acsTaskHTML(s, it){
  const n = itemCounts(s, it), r = rollup(s, it);
  const ktRows = (St._ktm || ktMap(s))[it.acs] || [];
  const kpend = ktRows.filter(x=>!(s.ktAsked||{})[x.code]).length;
  const grps = GRPS.map(([k, name]) => {
    const list = (it.els||[]).filter(e => e[0][0] === k);
    if (!list.length) return '';
    const done = list.filter(e => s.grades[elId(it.acs, e[0])]).length;
    const okey = it.acs+':'+k;
    const flagged = list.some(e => ((St._kte||{})[elId(it.acs,e[0])]||[]).length);
    return '<details class="grp"'+((St.openGrp&&St.openGrp[okey])||flagged?' open':'')+' data-grp="'+okey+'">'+
      '<summary><span>'+name+'</span><span class="cnt'+(done===list.length?' ok':'')+'">'+done+'/'+list.length+'</span>'+
      (flagged?'<span class="chip g2">KT</span>':'')+'</summary>'+
      '<div class="els">'+list.map(e=>elHTML(s,it,e)).join('')+'</div></details>';
  }).join('');
  return '<div class="item graded acst'+(r?' g'+r:'')+(ktRows.length?' ktflag':'')+'" id="i-'+it.id+'">'+
    (ktRows.length? '<div class="ktbar"><span class="chip g2">Knowledge test</span>'+
      (kpend? kpend+' of '+ktRows.length+' required question'+(ktRows.length>1?'s':'')+' still to ask' : 'all required questions asked')+'</div>' : '')+
    '<div class="acsh"><h3>'+esc(it.label)+
      (it.oral && it.acs.indexOf('I.')!==0? ' <span class="chip" style="font-weight:600">oral</span>':'')+'</h3>'+
      '<span class="spacer"></span>'+
      (r? '<span class="chip g'+r+'">'+r+' '+GL[r]+'</span>' : '')+
      '<span class="chip'+(n.done===n.total?' g3':'')+'">'+n.done+'/'+n.total+'</span>'+
    '</div>'+
    grps+
    (ktRows.length? '<div class="ktcodes">'+ktRows.map(x=>{
      const on = !!(s.ktAsked||{})[x.code];
      return '<label class="kc'+(on?' on':'')+'"><input type="checkbox" data-kc="'+esc(x.code)+'"'+(on?' checked':'')+'>'+
        '<span><code>'+esc(x.code)+'</code>'+(x.note?' — '+esc(x.note):'')+' asked</span></label>';
    }).join('')+'</div>' : '')+
    '<textarea class="note" data-note="'+it.id+'" rows="1" placeholder="Overall comment on this task…">'+esc(s.notes[it.id]||'')+'</textarea>'+
  '</div>';
}

/* ===================== render: item ===================== */
function itemHTML(s, it){
  if (it.type === 'acstask') return acsTaskHTML(s, it);
  if (it.type==='text'){
    return '<div class="item"><h3>'+esc(it.label)+'</h3><div class="note-read" style="margin-top:8px">'+nl2br(it.detail)+'</div></div>';
  }
  if (it.type==='check' || it.type==='qrcheck'){
    const on = !!s.checks[it.id];
    const box = '<label class="chk'+(on?' on':'')+'"><input type="checkbox" data-chk="'+it.id+'"'+(on?' checked':'')+'>'+
      '<span><span class="lb">'+esc(it.label)+'</span>'+(it.sub?'<span class="sub">'+esc(it.sub)+'</span>':'')+'</span></label>';
    if (it.type!=='qrcheck') return box;
    return '<div class="item">'+box+
      '<div class="qr"><div class="qrbox"><img class="qrimg" src="instructor-eval-qr.png" alt="QR code to the instructor evaluation">'+
      '<span class="ph">Instructor evaluation QR code — not loaded yet</span></div>'+
      '<div class="cap"><span class="eyebrow">Scan to evaluate your instructor</span>'+
      '<p>The applicant scans this with their phone and submits the evaluation before the plan of action begins.</p></div></div></div>';
  }
  const g = s.grades[it.id];
  const picked = s.qs[it.id]||[];
  const krows = it.acs ? ((St._ktm||ktMap(s))[it.acs]||[]) : [];
  const asked = s.ktAsked||{};
  const kpend = krows.filter(r=>!asked[r.code]).length;
  let ktbar='', ktcodes='';
  if (krows.length){
    ktbar = '<div class="ktbar"><span class="chip g2">Knowledge test</span>'+
      (kpend? kpend+' of '+krows.length+' required question'+(krows.length>1?'s':'')+' still to ask' : 'all required questions asked')+'</div>';
    ktcodes = '<div class="ktcodes">'+krows.map(r=>{
        const on = !!asked[r.code];
        return '<label class="kc'+(on?' on':'')+'"><input type="checkbox" data-kc="'+esc(r.code)+'"'+(on?' checked':'')+'>'+
          '<span><code>'+esc(r.code)+'</code>'+(r.note?' — '+esc(r.note):'')+'</span></label>';
      }).join('')+'</div>';
  }
  let q='';
  if (it.q && it.q.length){
    const need = it.pick||0;
    const ok = need ? picked.length>=need : picked.length>0;
    q = '<div class="qbank"><div class="qhead"><span class="eyebrow">'+(need?'Evaluator selects at least '+need:'Question bank')+'</span>'+
      '<span class="pickcount'+(ok?' ok':'')+'">'+picked.length+' / '+it.q.length+' asked</span></div><div class="qlist">'+
      it.q.map((qq,i)=>{
        const on = picked.indexOf(i)>-1;
        return '<label class="q'+(on?' on':'')+'"><input type="checkbox" data-q="'+it.id+'" data-qi="'+i+'"'+(on?' checked':'')+'>'+esc(qq)+'</label>';
      }).join('')+'</div></div>';
  }
  return '<div class="item graded'+(g?' g'+g:'')+(krows.length?' ktflag':'')+'" id="i-'+it.id+'">'+
    ktbar+
    '<h3>'+esc(it.label)+(it.oral&&it.acs&&it.acs.indexOf('I.')!==0?' <span class="chip" style="font-weight:600">oral</span>':'')+'</h3>'+
    (it.detail?'<div class="det">'+nl2br(it.detail)+'</div>':'')+
    ktcodes+
    (it.bul?'<ul>'+it.bul.map(b=>'<li>'+esc(b)+'</li>').join('')+'</ul>':'')+
    (it.std?'<div><span class="std">'+esc(it.std)+'</span></div>':'')+
    q+
    '<div class="grades">'+[3,2,1].map(n=>
      '<button class="gbtn" data-g="'+n+'" data-act="grade" data-item="'+it.id+'" aria-pressed="'+(g===n?'true':'false')+'"><b>'+n+'</b>'+GL[n]+'</button>'
    ).join('')+'</div>'+
    '<textarea class="note" id="n-'+it.id+'" data-note="'+it.id+'" placeholder="Notes for the debrief…" rows="1">'+esc(s.notes[it.id]||'')+'</textarea>'+
  '</div>';
}

/* ===================== render: views ===================== */
function homeHTML(){
  const rows = St.list.slice().sort((a,b)=>String(b.startedAt||b.updatedAt||'').localeCompare(String(a.startedAt||a.updatedAt||'')));
  return '<div class="wrap"><div class="sechead"><span class="eyebrow">Part 141 · Private Pilot</span>'+
    '<h2>Phase check records</h2><p>Start a phase check to run the plan of action, record the ground portion, and grade each task as you go. Records are shared with every check instructor on this app.</p></div>'+
    '<div class="row" style="margin-bottom:16px"><button class="btn primary" data-act="new">New phase check</button>'+
      '<button class="btn" data-act="stats">Statistics</button>'+
      (Api.ok?'<span class="mini">Records connected</span>':'<span class="mini">Records offline — kept in this browser and retried</span>')+'</div>'+
    (rows.length? '<div class="card tw"><table class="t"><thead><tr><th>Date</th><th>Phase</th><th>Applicant</th><th>Check instructor</th><th>Outcome</th><th>Ground audio</th><th></th></tr></thead><tbody>'+
      rows.map(r=>{
        const pr = r.grades? Object.keys(r.grades).length : 0;
        const oc = r.status==='final' ? '<span class="chip '+(r.outcome==='Satisfactory'?'g3':r.outcome==='Retest'?'g2':'g1')+'">'+esc(r.outcome)+'</span>'
          : '<span class="chip">'+(r.status==='active'?'In progress':r.status==='draft'?'Draft':'Debrief')+'</span>';
        return '<tr><td>'+esc(r.date||'')+'</td><td>'+esc((r.poaCode||'')+' · '+(r.poaName||''))+'</td><td>'+esc(r.applicant||'—')+'</td>'+
          '<td>'+esc(r.instructor||'—')+'</td><td>'+oc+'</td><td class="mini">'+((r.audio&&r.audio.length)? r.audio.length+' seg · '+dur((r.audio||[]).reduce((a,x)=>a+(x.ms||0),0)) : '—')+'</td>'+
          '<td style="text-align:right"><button class="btn sm" data-act="open" data-id="'+esc(r.id)+'">'+(r.status==='active'?'Resume':'Open')+'</button></td></tr>';
      }).join('')+'</tbody></table></div>'
      : '<div class="card"><p style="color:var(--text-2)">No phase checks recorded yet.</p></div>')+
    '<div class="stack" style="margin-top:16px">'+deviceCheckHTML()+helpHTML()+'</div>'+
  '</div>';
}

/* names already used, so the same CFI is spelled the same way every time —
   statistics are only as good as the spelling */
function recNames(){
  const seen = {};
  (St.list||[]).forEach(r => { const n = (r.recInstructor||'').trim(); if (n) seen[n] = 1; });
  return Object.keys(seen).sort();
}
/* ===================== statistics ===================== */
/* every gradable id in the app, mapped to a readable label, built once */
let LBL = null;
function labelFor(id){
  if (!LBL){
    LBL = {};
    POAS.forEach(p => p.sections.forEach(sec => sec.items.forEach(it => {
      if (it.type === 'task') LBL[it.id] = p.code+' · '+it.label;
      else if (it.type === 'acstask') (it.els||[]).forEach(e => {
        LBL[elId(it.acs, e[0])] = it.acs+'.'+e[0]+' — '+e[1];
      });
    })));
  }
  return LBL[id] || id;
}
const statRows = () => (St.list||[]).filter(r => r && r.status && r.status !== 'draft');
function statsFilter(rows){
  const days = +(St.stPeriod||0);
  const ph = St.stPhase || '';
  const cut = days ? Date.now() - days*864e5 : 0;
  return rows.filter(r => {
    if (ph && r.poa !== ph) return false;
    if (cut){ const t = Date.parse(r.startedAt || r.date || ''); if (!t || t < cut) return false; }
    return true;
  });
}
function tally(rows){
  const t = {n:rows.length, out:{Satisfactory:0, Retest:0, Discontinuance:0, pending:0}, g:{1:0,2:0,3:0}, def:{}, people:{}, cis:{}, applicants:{}};
  rows.forEach(r => {
    t.out[r.outcome && t.out[r.outcome]!==undefined ? r.outcome : (r.outcome||'pending')] =
      (t.out[r.outcome] !== undefined ? t.out[r.outcome] : t.out.pending) + 1;
    if (r.outcome && t.out[r.outcome] === undefined) t.out[r.outcome] = 1;
    const grades = r.grades || {};
    Object.keys(grades).forEach(id => {
      const g = grades[id];
      if (g===1||g===2||g===3) t.g[g]++;
      if (g===1||g===2){
        const d = t.def[id] = t.def[id] || {id, one:0, two:0};
        if (g===1) d.one++; else d.two++;
      }
    });
    const bucket = (map, key) => {
      const k = (key||'').trim() || '— not recorded —';
      const b = map[k] = map[k] || {name:k, n:0, sat:0, ret:0, dis:0, ones:0, twos:0};
      b.n++;
      if (r.outcome === 'Satisfactory') b.sat++;
      else if (r.outcome === 'Retest') b.ret++;
      else if (r.outcome === 'Discontinuance') b.dis++;
      Object.keys(grades).forEach(id => { if (grades[id]===1) b.ones++; else if (grades[id]===2) b.twos++; });
      return b;
    };
    bucket(t.people, r.recInstructor);
    bucket(t.cis, r.instructor);
    bucket(t.applicants, r.applicant);
  });
  return t;
}
function bar(pct, kind){
  return '<span class="sbar"><i class="'+(kind||'')+'" style="width:'+Math.max(0, Math.min(100, pct))+'%"></i></span>';
}
function peopleTable(map, who){
  const rows = Object.keys(map).map(k=>map[k]).sort((a,b)=>b.n-a.n);
  if (!rows.length) return '<p class="mini">Nothing recorded yet.</p>';
  return '<div class="tw"><table class="t"><thead><tr><th>'+esc(who)+'</th><th>Checks</th><th>Satisfactory</th><th>Retest</th><th>Disc.</th><th>Pass rate</th><th>Avg 1s</th><th>Avg 2s</th></tr></thead><tbody>'+
    rows.map(r=>{
      const decided = r.sat + r.ret + r.dis;
      const pct = decided ? Math.round(r.sat/decided*100) : 0;
      return '<tr><td>'+esc(r.name)+'</td><td>'+r.n+'</td><td>'+r.sat+'</td><td>'+r.ret+'</td><td>'+r.dis+'</td>'+
        '<td style="min-width:120px">'+(decided? bar(pct,'good')+' <span class="mini">'+pct+'%</span>' : '<span class="mini">—</span>')+'</td>'+
        '<td>'+(r.n? (r.ones/r.n).toFixed(1):'0')+'</td><td>'+(r.n? (r.twos/r.n).toFixed(1):'0')+'</td></tr>';
    }).join('')+'</tbody></table></div>';
}
function statsHTML(){
  const all = statRows(), rows = statsFilter(all), t = tally(rows);
  const graded = t.g[1]+t.g[2]+t.g[3];
  const pctOf = n => graded ? Math.round(n/graded*100) : 0;
  const decided = t.out.Satisfactory + t.out.Retest + t.out.Discontinuance;
  const passRate = decided ? Math.round(t.out.Satisfactory/decided*100) : 0;
  const defs = Object.keys(t.def).map(k=>t.def[k]).sort((a,b)=> (b.one*3+b.two) - (a.one*3+a.two)).slice(0,15);
  const worst = defs.length ? Math.max.apply(null, defs.map(d=>d.one*3+d.two)) : 1;

  const tile = (label, value, sub) =>
    '<div class="tile"><span class="eyebrow">'+esc(label)+'</span><div class="big">'+value+'</div>'+(sub?'<span class="mini">'+sub+'</span>':'')+'</div>';

  return '<div class="wrap"><div class="sechead"><span class="eyebrow">Red Arrow Flight Academy</span>'+
    '<h2>Phase check statistics</h2><p>Built from every finished phase check in the shared records. Outcome rates use checks that reached an outcome; grade counts use every item graded.</p></div>'+
    '<div class="row" style="margin-bottom:16px">'+
      '<select class="f" style="max-width:210px" data-sf="stPhase"><option value="">All phase checks</option>'+
        POAS.map(p=>'<option value="'+p.id+'"'+(St.stPhase===p.id?' selected':'')+'>'+esc(p.code+' · '+p.name)+'</option>').join('')+'</select>'+
      '<select class="f" style="max-width:190px" data-sf="stPeriod"><option value="">All time</option>'+
        [[90,'Last 90 days'],[180,'Last 6 months'],[365,'Last 12 months']].map(o=>'<option value="'+o[0]+'"'+(String(St.stPeriod)===String(o[0])?' selected':'')+'>'+o[1]+'</option>').join('')+'</select>'+
      '<span class="spacer"></span><button class="btn sm ghost" data-act="home">Back to records</button>'+
    '</div>'+
    (rows.length ? '' : '<div class="banner info" style="margin-bottom:14px"><span>No finished phase checks match this filter yet.</span></div>')+
    '<div class="tiles">'+
      tile('Phase checks', rows.length, decided+' with an outcome')+
      tile('Pass rate', passRate+'%', t.out.Satisfactory+' satisfactory of '+decided)+
      tile('Items graded', graded, rows.length? (graded/rows.length).toFixed(0)+' per check':'')+
      tile('Graded 3', pctOf(t.g[3])+'%', t.g[3]+' of '+graded)+
    '</div>'+
    '<div class="card" style="margin-top:14px"><span class="eyebrow">How items were graded</span>'+
      '<div class="gstack" style="margin-top:10px">'+
        [[3,'Pass','good'],[2,'Minor','warn'],[1,'Retest','bad']].map(x=>
          '<div class="grow"><span class="chip g'+x[0]+'">'+x[0]+' '+x[1]+'</span>'+bar(pctOf(t.g[x[0]]), x[2])+
          '<span class="mini">'+t.g[x[0]]+' · '+pctOf(t.g[x[0]])+'%</span></div>').join('')+
      '</div>'+
      '<div class="row" style="margin-top:12px; gap:16px">'+
        '<span class="mini">Outcomes: Satisfactory '+t.out.Satisfactory+' · Retest '+t.out.Retest+' · Discontinuance '+t.out.Discontinuance+
        (t.out.pending? ' · not yet finalized '+t.out.pending : '')+'</span></div>'+
    '</div>'+
    '<div class="card" style="margin-top:14px"><span class="eyebrow">By recommending instructor</span>'+
      '<p class="mini" style="margin:5px 0 10px">Whose students arrive ready. Avg 1s is the average number of items needing retest per check.</p>'+
      peopleTable(t.people, 'Recommending instructor')+'</div>'+
    '<div class="card" style="margin-top:14px"><span class="eyebrow">By check instructor</span>'+
      '<p class="mini" style="margin:5px 0 10px">Wide differences in pass rate or average 1s usually mean the standard is being applied differently, not that the students differ.</p>'+
      peopleTable(t.cis, 'Check instructor')+'</div>'+
    '<div class="card" style="margin-top:14px"><span class="eyebrow">Most common deficiencies</span>'+
      '<p class="mini" style="margin:5px 0 10px">Ranked by grade 1s, then 2s. This is the curriculum feedback — what the school keeps missing.</p>'+
      (defs.length? '<div class="gstack">'+defs.map(d=>
        '<div class="drow"><span class="dlab">'+esc(labelFor(d.id))+'</span>'+
        bar((d.one*3+d.two)/worst*100, 'bad')+
        '<span class="mini">'+d.one+' retest'+(d.two? ' · '+d.two+' minor':'')+'</span></div>').join('')+'</div>'
        : '<p class="mini">No deficiencies recorded.</p>')+
    '</div>'+
    '<div class="card" style="margin-top:14px"><span class="eyebrow">By applicant</span>'+
      peopleTable(t.applicants, 'Applicant')+'</div>'+
  '</div>';
}

function setupHTML(){
  const s = St.s;
  const poa = s? poaById(s.poa):null;
  return '<div class="wrap narrow"><div class="sechead"><span class="eyebrow">New phase check</span><h2>Set up the event</h2>'+
    '<p>Pick the phase, confirm the applicant details, then start the event. Starting begins the clock and the ground-portion audio recording.</p></div>'+
    '<div class="stack">'+
    '<div class="phases">'+POAS.map(p=>
      '<button class="pcard" data-act="pick" data-id="'+p.id+'" aria-pressed="'+(s&&s.poa===p.id?'true':'false')+'">'+
      '<span class="code">'+esc(p.code)+'</span><h3>'+esc(p.name)+'</h3><span class="meta">'+esc(p.meta)+'</span></button>').join('')+'</div>'+
    (s? '<div class="card stack">'+
      '<div class="grid2">'+
        '<div class="field"><label for="f-app">Applicant name</label><input class="f" id="f-app" data-f="applicant" value="'+esc(s.applicant)+'" placeholder="Last, First"></div>'+
        '<div class="field"><label for="f-date">Date</label><input class="f" id="f-date" type="date" data-f="date" value="'+esc(s.date)+'"></div>'+
        '<div class="field"><label for="f-acft">Aircraft make and model</label><input class="f" id="f-acft" data-f="aircraft" value="'+esc(s.aircraft)+'" placeholder="Cessna 172S / Redbird FMX"></div>'+
        '<div class="field"><label for="f-ci">Check instructor</label><input class="f" id="f-ci" data-f="instructor" value="'+esc(s.instructor)+'" placeholder="Your name"></div>'+
        '<div class="field"><label for="f-rec">Recommending instructor</label><input class="f" id="f-rec" data-f="recInstructor" value="'+esc(s.recInstructor||'')+'" placeholder="CFI who recommended the applicant" list="rec-names"></div>'+
        '<datalist id="rec-names">'+recNames().map(n=>'<option value="'+esc(n)+'">').join('')+'</datalist>'+
      '</div>'+
      (poa.isFinal? '<hr class="hr"><div><span class="eyebrow">Knowledge test deficiencies</span>'+
        '<p style="color:var(--text-2); font-size:13.5px; margin:6px 0 10px">Enter each ACS code the applicant missed on the airman knowledge test. Each one becomes a required, graded oral item in the ground portion. You can add more during the check.</p>'+
        ktdHTML(s)+'</div>':'')+
      '<div class="banner info"><span>One button: the event clock and the ground-portion audio recording start together. A pause may not exceed 5:00 — recording resumes automatically at the limit and the overrun is logged.</span></div>'+
      (!Api.url()||Api.pin() ? '' : '<div class="banner bad"><span><b>Access code needed before you start.</b> Without it nothing this device records reaches the school’s records.<br>'+pinField()+'</span></div>')+
      (micPassed()||Chk.mic==='ok' ? '' : '<div class="banner warn"><span>The microphone has not been tested on this device. Test it now — the browser asks for permission the first time, and you do not want that prompt appearing mid-oral.</span></div>')+
      '<div class="row"><button class="btn rec" data-act="start"><span class="dot" style="width:9px;height:9px;border-radius:50%;background:currentColor"></span>Start event &amp; recording</button><span class="mini">'+esc(poa.code+' · '+poa.name)+'</span></div>'+
    '</div>'+
    (micPassed()||Chk.mic==='ok' ? '' : deviceCheckHTML()) : '')+
    '</div></div>';
}

function ktdHTML(s){
  const m = ktMap(s), keys = Object.keys(m).filter(k=>ACS_INDEX[k]);
  const secs = sectionsFor(s);
  keys.sort((a,b)=>{
    const ia = secs.findIndex(x=>x.items.some(i=>i.acs===a)), ib = secs.findIndex(x=>x.items.some(i=>i.acs===b));
    return ia-ib || a.localeCompare(b);
  });
  const un = ktUnmatched(s);
  const total = (s.ktd||[]).length, cov = ktCovered(s);
  const asked = s.ktAsked||{};
  let out = '<div class="kt">'+
    '<div class="field"><label for="kt-paste">Codes from the airman knowledge test report</label>'+
    '<textarea class="f" id="kt-paste" rows="2" placeholder="PA.I.B.K1  PA.VI.B.K2  PA.IX.C.K3… — paste the whole list"></textarea></div>'+
    '<div class="row"><button class="btn sm" data-act="ktadd">Match to ACS tasks</button>'+
      (total? '<span class="mini">'+total+' code'+(total>1?'s':'')+' · '+keys.length+' task'+(keys.length===1?'':'s')+' flagged · '+cov+'/'+total+' asked</span>'+
              '<span class="spacer"></span><button class="btn sm ghost" data-act="ktclear">Clear all</button>' : '<span class="mini">nothing entered yet</span>')+
    '</div>';
  if (keys.length){
    out += '<div class="stack" style="gap:8px; margin-top:4px">'+keys.map(k=>{
      const info = ACS_INDEX[k], rows = m[k];
      const pend = rows.filter(r=>!asked[r.code]).length;
      return '<div class="ktgroup"><div class="row" style="gap:9px">'+
        '<span class="chip g2">'+esc(k)+'</span><b style="font-size:14px">'+esc(info.t)+'</b>'+
        '<span class="spacer"></span>'+
        (pend? '<span class="chip g2">'+pend+' to ask</span>' : '<span class="chip g3">asked</span>')+
        '<button class="btn sm" data-act="gosec" data-sid="acs'+esc(info.area)+'">Area '+esc(info.area)+'</button>'+
        '<button class="btn sm ghost" data-act="ktdeltask" data-tk="'+esc(k)+'">Remove</button></div>'+
        '<div class="mini" style="margin-top:5px">'+rows.map(r=>esc(r.code)).join(' · ')+'</div></div>';
    }).join('')+'</div>';
  }
  if (un.length){
    out += '<div class="banner warn" style="margin-top:6px"><span><b>Unmatched:</b> '+un.map(r=>esc(r.code)).join(', ')+
      ' — no ACS task in this list carries that area and task letter. Check the code, or ask it under the closest task.'+
      ' <button class="btn sm ghost" data-act="ktdelun">Remove these</button></span></div>';
  }
  return out+'</div>';
}

function runHTML(){
  const s = St.s, secs = sectionsFor(s), sec = secs[St.sec];
  St._ktm = ktMap(s); St._kte = ktElements(s);
  const nav = '<nav class="nav" aria-label="Sections"><ol>'+secs.map((x,i)=>{
    const d = secDone(s,x), kp = secKtPending(s,x);
    return '<li><button data-act="sec" data-i="'+i+'" aria-current="'+(i===St.sec?'true':'false')+'" class="'+(d?'done':'')+'">'+
      '<span class="n">'+(i+1)+'</span><span>'+esc(x.title)+'</span><span class="st">'+(kp?'<span class="ktdot" title="'+kp+' knowledge test question(s) to ask">'+kp+'</span>':(d?'✓':''))+'</span></button></li>';
  }).join('')+'</ol></nav>';

  let body = '<div class="sechead"><span class="eyebrow">'+esc(s.poaCode+' · '+s.poaName+(sec.kind==='ground'?' · recorded':''))+'</span><h2>'+esc(sec.title)+'</h2>'+
    (sec.lead?'<p>'+esc(sec.lead)+'</p>':'')+'</div>';
  if (sec.scenario) body += '<div class="scenario" style="margin-bottom:14px">'+sec.scenario.map(p=>'<p>'+esc(p)+'</p>').join('')+'</div>';
  if (sec.kind==='ktd'){
    body += '<div class="card" style="margin-bottom:12px">'+ktdHTML(s)+'</div>';
    if (!(s.ktd||[]).length) body += '<div class="banner info" style="margin-bottom:12px"><span>Nothing entered. If the knowledge test report shows no missed codes, tick it off in Documents &amp; Administrative and move on.</span></div>';
  }
  if (sec.acs){
    const kp = secKtPending(s, sec);
    if (kp) body += '<div class="banner warn" style="margin-bottom:12px"><span>'+kp+' knowledge test deficiency question'+(kp>1?'s':'')+' must be asked in this area — the flagged tasks are marked below.</span></div>';
  }
  body += '<div class="stack">'+sec.items.map(it=>itemHTML(s,it)).join('')+'</div>';

  const pr = progress(s);
  const foot = '<button class="btn" data-act="prev"'+(St.sec===0?' disabled':'')+'>Back</button>'+
    '<div class="prog" role="progressbar" aria-valuenow="'+pr.pct+'" aria-valuemin="0" aria-valuemax="100"><i style="width:'+pr.pct+'%"></i></div>'+
    '<span class="mini">'+pr.done+'/'+pr.total+' graded</span>'+
    (St.sec<secs.length-1 ? '<button class="btn primary" data-act="next">Next</button>' : '<button class="btn primary" data-act="endevent">End event</button>');
  return {main:'<div class="wrap"><div class="shell">'+nav+'<div>'+body+'</div></div></div>', foot};
}

function doneHTML(){
  const s = St.s, secs = sectionsFor(s), locked = s.status==='final';
  St._ktm = ktMap(s); St._kte = ktElements(s);
  const t = gradables(s);
  const def = t.filter(i=>s.grades[i.id]===1), min = t.filter(i=>s.grades[i.id]===2);
  const ungraded = t.filter(i=>!s.grades[i.id]);
  const sp = splitTimes(s);
  const elapsed = s.endedAt? new Date(s.endedAt)-new Date(s.startedAt) : 0;
  const recMs = (s.audio||[]).reduce((a,x)=>a+(x.ms||0),0);
  const pauses = (s.events||[]).filter(e=>e.type==='pause').length;
  const autos = (s.events||[]).filter(e=>e.type==='auto_resume').length;

  const defTable = rows => '<div class="tw"><table class="t"><thead><tr><th>Grade</th><th>Task</th><th>Note</th></tr></thead><tbody>'+
    rows.map(i=>'<tr><td><span class="chip g'+s.grades[i.id]+'">'+s.grades[i.id]+' '+GL[s.grades[i.id]]+'</span></td><td>'+esc(i.label)+'</td><td style="color:var(--text-2)">'+esc(s.notes[i.id]||'—')+'</td></tr>').join('')+
    '</tbody></table></div>';

  return '<div class="wrap narrow"><div class="sechead"><span class="eyebrow">'+esc(s.poaCode+' · '+s.poaName)+'</span>'+
    '<h2>'+(locked?'Phase check record':'Debrief and finalize')+'</h2>'+
    '<p>'+esc(s.applicant||'Applicant')+' · '+esc(s.date)+' · '+esc(s.aircraft||'aircraft n/a')+' · CI '+esc(s.instructor||'—')+
      (s.recInstructor? ' · recommended by '+esc(s.recInstructor) : '')+'</p></div>'+
  '<div class="stack">'+
    '<div class="card"><div class="row" style="gap:26px">'+
      '<div><span class="eyebrow">Ground time</span><div class="clock" style="margin-top:2px">'+hms(sp.ground)+'</div></div>'+
      '<div><span class="eyebrow">Flight time</span><div class="clock" style="margin-top:2px">'+hms(sp.flight)+'</div></div>'+
      '<div><span class="eyebrow">Total</span><div class="clock" style="margin-top:2px">'+hms(elapsed)+'</div></div>'+
      '<div><span class="eyebrow">Ground audio</span><div class="clock" style="margin-top:2px">'+hms(recMs)+'</div></div>'+
      '<div><span class="eyebrow">Pauses</span><div class="clock" style="margin-top:2px">'+pauses+(autos?' <span class="mini">('+autos+' auto)</span>':'')+'</div></div>'+
      '<div><span class="eyebrow">Graded</span><div class="clock" style="margin-top:2px">'+progress(s).done+'/'+progress(s).total+'</div></div>'+
    '</div></div>'+
    (ungraded.length? '<div class="banner warn"><span>'+ungraded.length+' item'+(ungraded.length>1?'s':'')+' still ungraded: '+esc(ungraded.slice(0,8).map(i=>i.code||i.label).join(', '))+(ungraded.length>8?'…':'')+'</span></div>':'')+
    ((s.ktd||[]).length? '<div class="card"><span class="eyebrow">Knowledge test deficiencies — '+ktCovered(s)+' of '+s.ktd.length+' asked</span>'+
      '<div class="tw" style="margin-top:8px"><table class="t"><thead><tr><th>Code</th><th>ACS task</th><th>Asked</th></tr></thead><tbody>'+
      s.ktd.map(r=>{
        const info = ACS_INDEX[(r.area||'')+'.'+(r.task||'')];
        const on = (s.ktAsked||{})[r.code];
        return '<tr><td><span class="chip">'+esc(r.code)+'</span></td><td>'+(info? esc(info.area+'.'+info.l+' — '+info.t):'<span style="color:var(--g2)">unmatched</span>')+'</td>'+
          '<td>'+(on?'<span class="chip g3">yes</span>':'<span class="chip g1">no</span>')+'</td></tr>';
      }).join('')+'</tbody></table></div></div>':'')+
    (def.length? '<div class="card"><span class="eyebrow">Grade 1 — must be retested</span>'+defTable(def)+'</div>':'')+
    (min.length? '<div class="card"><span class="eyebrow">Grade 2 — minor, to be addressed</span>'+defTable(min)+'</div>':'')+
    (!def.length&&!min.length? '<div class="banner info"><span>No deficiencies recorded.</span></div>':'')+
    '<div class="card"><span class="eyebrow">Outcome</span><div class="row" style="margin-top:9px">'+
      ['Satisfactory','Retest','Discontinuance'].map(o=>'<button class="gbtn" data-act="outcome" data-o="'+o+'" data-g="'+(o==='Satisfactory'?3:o==='Retest'?2:1)+'" aria-pressed="'+(s.outcome===o?'true':'false')+'"'+(locked?' disabled':'')+'>'+o+'</button>').join('')+
      '</div>'+
      '<textarea class="note" data-f="debrief" rows="3" placeholder="Debrief summary — this goes on the record and into the PDF…"'+(locked?' readonly':'')+'>'+esc(s.debrief||'')+'</textarea>'+
    '</div>'+
    ((s.audio||[]).length? '<div class="card"><span class="eyebrow">Ground portion recording</span><div class="aud" style="margin-top:10px">'+
      s.audio.map(a=>'<div class="seg"><span class="chip">SEG '+a.seq+'</span><span class="mini">'+mmss(a.ms)+' · '+Math.round((a.bytes||0)/1024)+' KB</span>'+
        (LocalAudio[a.seq]? '<audio controls preload="none" src="'+URL.createObjectURL(LocalAudio[a.seq])+'"></audio>':'')+
        (a.link? '<a class="btn sm" href="'+esc(a.link)+'" target="_blank" rel="noopener">Open in Drive</a>'
          : a.failed? '<span class="chip g1">not uploaded ('+esc(a.failed)+')</span>'
          : '<span class="chip g2">local only</span>')+
        (LocalAudio[a.seq]? '<button class="btn sm ghost" data-act="dlseg" data-seq="'+a.seq+'">Save file</button>':'')+
        '</div>').join('')+'</div></div>':'<div class="banner warn"><span>No audio was captured for this event.</span></div>')+
    '<div class="card"><span class="eyebrow">Flight Schedule Pro notes</span>'+
      '<textarea class="note" id="fsp" rows="7" readonly>'+esc(fspText(s))+'</textarea>'+
      '<div class="row" style="margin-top:8px"><button class="btn sm" data-act="copyfsp">Copy notes</button><span class="mini">paste into the applicant’s electronic file</span></div></div>'+
    '<div class="card"><div class="row"><button class="btn" data-act="pdf">Export POA as PDF</button>'+
      (locked? '<span class="chip g3">Finalized '+esc((s.finalizedAt||'').slice(0,10))+'</span>'
             : '<button class="btn primary" data-act="finalize">Finalize record</button>')+
      '<span class="spacer"></span><button class="btn ghost" data-act="home">All records</button></div></div>'+
    '<div class="card"><span class="eyebrow">Event log</span><div class="tw" style="margin-top:8px"><table class="t"><tbody>'+
      (s.events||[]).map(e=>'<tr><td class="mini" style="white-space:nowrap">'+esc(new Date(e.t).toLocaleTimeString())+'</td><td><b>'+esc(e.type)+'</b></td><td style="color:var(--text-2)">'+esc(e.detail||'')+'</td></tr>').join('')+
      '</tbody></table></div></div>'+
  '</div></div>';
}

/* ===================== FSP notes ===================== */
function fspText(s){
  const t = gradables(s);
  const L = [];
  L.push(s.poaCode+' — '+s.poaName+' phase check ('+s.cert+')');
  L.push('Applicant: '+(s.applicant||'')+'   Date: '+s.date+'   Aircraft: '+(s.aircraft||'n/a'));
  L.push('Check instructor: '+(s.instructor||'')+'   Recommending instructor: '+(s.recInstructor||'not recorded'));
  if (s.startedAt){
    const sp = splitTimes(s);
    L.push('Ground time: '+hms(sp.ground)+'   Flight time: '+hms(sp.flight)+'   Total: '+(s.endedAt?hms(new Date(s.endedAt)-new Date(s.startedAt)):'n/a'));
    L.push('Ground audio recorded: '+hms((s.audio||[]).reduce((a,x)=>a+(x.ms||0),0)));
  }
  L.push('Outcome: '+(s.outcome||'pending'));
  const d1 = t.filter(i=>s.grades[i.id]===1), d2 = t.filter(i=>s.grades[i.id]===2);
  L.push('');
  L.push('RETEST REQUIRED (grade 1): '+(d1.length? '':'none'));
  d1.forEach(i=>L.push('  • '+i.label+(s.notes[i.id]?' — '+s.notes[i.id]:'')));
  L.push('MINOR, TO BE ADDRESSED (grade 2): '+(d2.length? '':'none'));
  d2.forEach(i=>L.push('  • '+i.label+(s.notes[i.id]?' — '+s.notes[i.id]:'')));
  if ((s.ktd||[]).length){
    L.push('');
    L.push('KNOWLEDGE TEST DEFICIENCIES ('+ktCovered(s)+' of '+s.ktd.length+' asked):');
    s.ktd.forEach(r=>{
      const info = ACS_INDEX[(r.area||'')+'.'+(r.task||'')];
      L.push('  '+((s.ktAsked||{})[r.code]?'[x]':'[ ]')+' '+r.code+(info? '  '+info.area+'.'+info.l+' '+info.t : '  (unmatched code)'));
    });
  }
  if (s.debrief){ L.push(''); L.push('DEBRIEF: '+s.debrief); }
  return L.join('\n');
}

/* ===================== PDF ===================== */
function buildPDF(s){
  if (!window.jspdf || !window.jspdf.jsPDF) return null;
  const {jsPDF} = window.jspdf;
  const d = new jsPDF({unit:'pt', format:'letter'});
  const M=52, W=612-M*2, BOT=740;
  let y=M;
  const nl = n => { y += (n||0); if (y>BOT){ d.addPage(); y=M; } };
  const txt = (str, opt) => {
    opt = opt||{};
    d.setFont('helvetica', opt.bold?'bold':(opt.italic?'italic':'normal'));
    d.setFontSize(opt.size||10);
    d.setTextColor(opt.grey?110:20);
    const lines = d.splitTextToSize(String(str), opt.w||W);
    lines.forEach(l=>{ if (y>BOT){ d.addPage(); y=M; } d.text(l, opt.x||M, y); y += (opt.lh||(opt.size?opt.size*1.3:13)); });
  };
  const rule = () => { nl(4); d.setDrawColor(200); d.line(M,y,M+W,y); nl(10); };

  txt('RED ARROW FLIGHT ACADEMY', {bold:true, size:13});
  txt('Plan of Action — '+s.poaCode+' · '+s.poaName+'  ('+s.cert+')', {size:11});
  nl(4);
  txt('Applicant: '+(s.applicant||'')+'        Date: '+s.date, {size:10});
  txt('Aircraft: '+(s.aircraft||'n/a')+'        Check instructor: '+(s.instructor||''), {size:10});
  txt('Recommending instructor: '+(s.recInstructor||'not recorded'), {size:10});
  const recMs=(s.audio||[]).reduce((a,x)=>a+(x.ms||0),0);
  const sp = splitTimes(s);
  txt('GROUND TIME: '+hms(sp.ground)+'        FLIGHT TIME: '+hms(sp.flight)+
      '        Total: '+(s.endedAt?hms(new Date(s.endedAt)-new Date(s.startedAt)):'n/a'), {bold:true, size:10});
  txt('Ground audio: '+hms(recMs)+' in '+(s.audio||[]).length+' segment(s)'+
      '        Pauses: '+(s.events||[]).filter(e=>e.type==='pause').length+
      ' (auto-resumed '+(s.events||[]).filter(e=>e.type==='auto_resume').length+')', {size:9, grey:true});
  txt('OUTCOME: '+(s.outcome||'pending').toUpperCase(), {bold:true, size:11});
  rule();

  if ((s.ktd||[]).length){
    txt('Knowledge test deficiencies — '+ktCovered(s)+' of '+s.ktd.length+' asked', {bold:true, size:11});
    nl(2);
    s.ktd.forEach(r=>{
      const info = ACS_INDEX[(r.area||'')+'.'+(r.task||'')];
      txt(((s.ktAsked||{})[r.code]?'[x] ':'[ ] ')+r.code+'   '+(info? info.area+'.'+info.l+' — '+info.t : '(unmatched code)'), {size:9.5, x:M+8, w:W-8});
    });
    rule();
  }
  const KTM = ktMap(s);

  sectionsFor(s).forEach(sec=>{
    if (!sec.items.length) return;
    nl(6); txt(sec.title.toUpperCase(), {bold:true, size:10.5});
    nl(2);
    sec.items.forEach(it=>{
      if (it.type==='text') return;
      if (it.type==='check' || it.type==='qrcheck'){
        txt((s.checks[it.id]?'[x] ':'[ ] ')+it.label, {size:9.5, x:M+8, w:W-8, grey:!s.checks[it.id]});
        return;
      }
      if (it.type==='acstask'){
        const r = rollup(s, it), n = itemCounts(s, it);
        const kr = KTM[it.acs]||[];
        nl(4);
        txt((r? r+' '+GL[r].toUpperCase() : '— not graded')+'   '+it.label+'   ['+n.done+'/'+n.total+' elements]'+
            (kr.length? '   << KNOWLEDGE TEST: '+kr.map(x=>x.code).join(', ') : ''), {bold:true, size:9.5, x:M+8, w:W-8});
        (it.els||[]).forEach(e=>{
          const id = elId(it.acs, e[0]), g = s.grades[id], note = s.notes[id];
          if (!g && !note) return;
          txt((g||'-')+'  '+it.acs+'.'+e[0]+'  '+e[1], {size:8.5, x:M+20, w:W-20});
          if (note) txt('    note: '+note, {size:8.5, x:M+28, w:W-28, italic:true});
        });
        if (n.done < n.total) txt('('+(n.total-n.done)+' element(s) not graded)', {size:8, x:M+20, w:W-20, grey:true});
        if (s.notes[it.id]) txt('Task note: '+s.notes[it.id], {size:9, x:M+20, w:W-20, italic:true});
        return;
      }
      const g = s.grades[it.id];
      const kr = it.acs ? (KTM[it.acs]||[]) : [];
      txt((g? g+' '+GL[g].toUpperCase() : '— not graded')+'   '+it.label+(kr.length? '   << KNOWLEDGE TEST: '+kr.map(r=>r.code).join(', ') : ''), {bold:true, size:9.5, x:M+8, w:W-8});
      if (s.notes[it.id]) txt('Notes: '+s.notes[it.id], {size:9, x:M+20, w:W-20, italic:true});
      const picked = s.qs[it.id]||[];
      if (it.q && picked.length) picked.forEach(i=>txt('· '+it.q[i], {size:8.5, x:M+20, w:W-20, grey:true}));
      nl(2);
    });
  });

  if (s.debrief){ rule(); txt('Debrief', {bold:true, size:11}); nl(2); txt(s.debrief, {size:9.5}); }
  rule(); nl(14);
  txt('Check instructor signature: ______________________________        Date: ______________', {size:9.5});
  nl(20);
  txt('Applicant signature: ____________________________________        Date: ______________', {size:9.5});
  nl(16);
  txt('Retest: any unsatisfactory task will be retrained by the instructor and retested by the check instructor signing this plan of action.', {size:8, grey:true});

  return d;
}
function exportPDF(){
  const s = St.s, d = buildPDF(s);
  if (!d){ flash('PDF library did not load in this view.','bad'); return; }
  const name = (s.poaCode+'-'+s.poaName+'-'+(s.applicant||'applicant')+'-'+s.date).replace(/[^A-Za-z0-9\-_. ]/g,'').replace(/\s+/g,'_')+'.pdf';
  saveBlob(d.output('blob'), name);
  /* retry an archive that failed at finalize (e.g. offline) */
  if (s.status==='final' && !s.pdfUploadedAt) archivePDF(s);
}
/* Upload the signed report to Storage (poa.pdf); the server stamps
   pdfUploadedAt on the session. Resolves false if it could not be archived. */
async function archivePDF(s){
  const d = buildPDF(s);
  if (!d) return false;
  try {
    const r = await fetch('/api/epoa/upload', {
      method:'POST', credentials:'include',
      headers:{'Content-Type':'application/pdf', 'x-session-id':s.id, 'x-kind':'poa'},
      body: d.output('blob')
    });
    if (!r.ok) return false;
  } catch(e){ return false; }
  s.pdfUploadedAt = new Date().toISOString(); lsPut(s);
  return true;
}

/* ===================== render ===================== */
function render(){
  const bar = $('#bar'), main = $('#main'), foot = $('#foot');
  bar.innerHTML = barHTML();
  let f = '';
  let html = '';
  if (St.view==='stats') html = statsHTML();
  else if (St.view==='home') html = homeHTML();
  else if (St.view==='setup') html = setupHTML();
  else if (St.view==='run'){ const r = runHTML(); html = r.main; f = r.foot; }
  else if (St.view==='done') html = doneHTML();
  if (St.needPin) html = '<div class="wrap" style="padding-block:14px 0"><div class="banner bad">'+
    '<span><b>The access code was rejected.</b> Everything you grade is being kept in this browser and will be sent up as soon as the code is accepted.<br>'+pinField()+'</span></div></div>' + html;
  if (St.note) html = '<div class="wrap" style="padding-block:14px 0"><div class="banner '+esc(St.note.kind)+'">'+
    '<span>'+esc(St.note.msg)+'</span></div></div>' + html;
  main.innerHTML = html;
  foot.innerHTML = f; foot.hidden = !f;
  $('#modal').innerHTML = St.modal || '';
  $$('textarea.note').forEach(autosize);
  $$('img.qrimg').forEach(im=>{
    const mark = () => { const b = im.closest('.qrbox'); if (b) b.classList.add('empty'); };
    im.addEventListener('error', mark);
    if (im.complete && !im.naturalWidth) mark();
  });
}
function autosize(t){ t.style.height='auto'; t.style.height = Math.min(320, Math.max(44, t.scrollHeight))+'px'; }

/* ===================== events ===================== */
document.addEventListener('click', async e => {
  const b = e.target.closest('[data-act]');
  if (!b) return;
  const act = b.dataset.act;
  if (['new','home','open','start'].indexOf(act)>-1) stopMeter();
  if (act==='new'){ St.s = null; St.view='setup'; render(); }
  else if (act==='pick'){
    const keep = St.s;
    St.s = newSession(b.dataset.id);
    if (keep){ St.s.applicant=keep.applicant; St.s.date=keep.date; St.s.aircraft=keep.aircraft; St.s.instructor=keep.instructor; St.s.ktd=keep.ktd; }
    render();
  }
  else if (act==='home'){
    if (St.s && St.s.status==='active'){ confirmModal('Leave the event running?','The event clock and recording keep running. You can reopen it from the records list.', ()=>{ St.view='home'; St.modal=null; render(); }); return; }
    St.s=null; St.view='home'; render();
  }
  else if (act==='open'){
    const row = St.list.filter(r=>r.id===b.dataset.id)[0];
    if (!row) return;
    St.s = JSON.parse(JSON.stringify(row));
    St.s.grades=St.s.grades||{}; St.s.notes=St.s.notes||{}; St.s.checks=St.s.checks||{}; St.s.qs=St.s.qs||{}; St.s.ktd=St.s.ktd||[]; St.s.ktAsked=St.s.ktAsked||{}; St.s.events=St.s.events||[]; St.s.audio=St.s.audio||[];
    Rec.seq = (St.s.audio||[]).reduce((a,x)=>Math.max(a,x.seq||0),0);
    St.view = St.s.status==='active' ? 'run' : 'done'; St.sec=0; render();
  }
  else if (act==='start'){ startEvent(); }
  else if (act==='sec'){ St.sec = +b.dataset.i; render(); window.scrollTo({top:0}); }
  else if (act==='next'){ St.sec = Math.min(sectionsFor(St.s).length-1, St.sec+1); render(); window.scrollTo({top:0}); }
  else if (act==='prev'){ St.sec = Math.max(0, St.sec-1); render(); window.scrollTo({top:0}); }
  else if (act==='grade'){
    const id = b.dataset.item, g = +b.dataset.g;
    St.s.grades[id] = (St.s.grades[id]===g) ? undefined : g;
    if (!St.s.grades[id]) delete St.s.grades[id];
    save();
    $$('[data-act="grade"][data-item="'+id+'"]').forEach(x=>x.setAttribute('aria-pressed', (+x.dataset.g===St.s.grades[id])?'true':'false'));
    const paint = (node) => {
      if (!node) return;
      node.classList.remove('g1','g2','g3');
      if (St.s.grades[id]) node.classList.add('g'+St.s.grades[id]);
    };
    paint($('#i-'+cssEsc(id)));
    paint($('#e-'+cssEsc(id)));
    const tk = taskOfEl(id);
    if (tk) patchAcsTask(tk);
    patchProgress();
  }
  else if (act==='elnote'){
    const id = b.dataset.id, row = $('#e-'+cssEsc(id));
    if (!row) return;
    let ta = row.querySelector('textarea[data-note]');
    if (ta){
      if (!ta.value.trim()){ ta.remove(); if (St.openNotes) delete St.openNotes[id]; b.textContent = '+ comment'; return; }
      ta.focus(); return;
    }
    St.openNotes = St.openNotes || {}; St.openNotes[id] = true;
    ta = document.createElement('textarea');
    ta.className = 'note elnote'; ta.rows = 1; ta.dataset.note = id;
    ta.placeholder = 'Comment…'; ta.value = St.s.notes[id] || '';
    row.appendChild(ta); autosize(ta); ta.focus();
  }
  else if (act==='stats'){ St.view='stats'; render(); window.scrollTo({top:0}); }
  else if (act==='testmic'){ testMic(); }
  else if (act==='setname'){
    const box = $('#ci-name');
    if (!box){ St.me.name=''; try{ localStorage.removeItem('epoa.ci'); }catch(e){} renderChk(); return; }
    const v = (box.value||'').trim();
    if (!v) return;
    St.me.name = v;
    try { localStorage.setItem('epoa.ci', v); } catch(e){}
    if (St.s && !St.s.instructor) { St.s.instructor = v; save(); }
    renderChk();
  }
  else if (act==='setapi'){
    const box = $('#api-url'); if (!box || !box.value.trim()) return;
    Api.setUrl(box.value); renderChk(); refreshList();
  }
  else if (act==='setpin'){
    const box = $('#api-pin');
    if (!box){ Api.setPin(''); renderChk(); return; }
    if (!box.value.trim()) return;
    Api.setPin(box.value); renderChk();
    (async()=>{
      try {
        await Api.call('ping'); Api.ok = true; St.needPin = false;
        const held = lsGet();
        const mine = Object.keys(held).map(k=>held[k]).filter(x=>x && x.status && x.status!=='draft');
        let sent = 0;
        for (const rec of mine){ try { await Api.call('save', {session:rec}); sent++; } catch(err){ break; } }
        flash('Connected to the school records.'+(sent? ' '+sent+' held record'+(sent===1?'':'s')+' sent up.':''),'info');
      } catch(e){ Api.ok = false; }
      render(); refreshList();
    })();
  }
  else if (act==='ping'){
    (async()=>{ try { await Api.call('ping'); Api.ok=true; } catch(e){ Api.ok=false; } renderChk(); })();
  }
  else if (act==='recstart'){
    const ok = await recStart();
    if (ok) logEv('audio_start','Ground recording started');
    else flash('Audio recording could not start — check that this view is allowed to use the microphone.','warn');
    render();
  }
  else if (act==='pause'){ recPause(); }
  else if (act==='resume'){ recResume(false); }
  else if (act==='groundend'){
    confirmModal('End the ground portion?',
      'Ground time is stamped at '+hms(splitTimes(St.s).ground)+' and the audio stops. The flight portion runs from here with no recording, and the clock keeps going. This cannot be undone for this event.', ()=>{
      St.s.groundEndedAt = new Date().toISOString();
      St.s.groundMs = splitTimes(St.s).ground;
      recStopAll('Ground portion complete — ground time '+hms(St.s.groundMs));
      St.modal=null; save(true); render();
    });
  }
  else if (act==='endevent'){
    const pr = progress(St.s);
    confirmModal('End the event?', (pr.done<pr.total? (pr.total-pr.done)+' of '+pr.total+' tasks are still ungraded. ':'')+'Recording stops and the event moves to debrief.', ()=>{ St.modal=null; endEvent(); });
  }
  else if (act==='outcome'){ St.s.outcome = St.s.outcome===b.dataset.o ? '' : b.dataset.o; save(); render(); }
  else if (act==='finalize'){ finalize(); render(); }
  else if (act==='pdf'){ exportPDF(); }
  else if (act==='copyfsp'){
    const ta = $('#fsp');
    try { await navigator.clipboard.writeText(ta.value); flash('Notes copied.','info'); }
    catch(err){ ta.removeAttribute('readonly'); ta.select(); document.execCommand&&document.execCommand('copy'); ta.setAttribute('readonly',''); flash('Notes selected — copy with your keyboard if the copy button is blocked.','info'); }
  }
  else if (act==='dlseg'){
    const blob = LocalAudio[+b.dataset.seq];
    if (!blob) return;
    saveBlob(blob, 'ground-audio-seg'+b.dataset.seq+(Rec.mime.indexOf('mp4')>-1?'.m4a':'.webm'));
  }
  else if (act==='ktadd'){
    const box = $('#kt-paste');
    const found = parseKT((box&&box.value)||'');
    if (!found.length){ flash('No ACS codes recognized — they look like PA.I.B.K1.','warn'); return; }
    const have = {}; (St.s.ktd||[]).forEach(r=>have[r.code]=true);
    const add = found.filter(r=>!have[r.code]);
    St.s.ktd = (St.s.ktd||[]).concat(add);
    if (box) box.value='';
    save(); render();
    flash(add.length+' code'+(add.length===1?'':'s')+' added'+(found.length-add.length? ', '+(found.length-add.length)+' already on the list':'')+'.','info');
  }
  else if (act==='ktdeltask'){
    const tk = b.dataset.tk;
    St.s.ktd = (St.s.ktd||[]).filter(r=>{
      const hit = (r.area+'.'+r.task)===tk;
      if (hit && St.s.ktAsked) delete St.s.ktAsked[r.code];
      return !hit;
    });
    save(); render();
  }
  else if (act==='ktdelun'){
    St.s.ktd = (St.s.ktd||[]).filter(r=>!!ACS_INDEX[(r.area||'')+'.'+(r.task||'')]);
    save(); render();
  }
  else if (act==='ktclear'){
    confirmModal('Clear all knowledge test codes?','Every flagged task loses its required questions. Grades and notes are kept.', ()=>{
      St.s.ktd=[]; St.s.ktAsked={}; St.modal=null; save(); render();
    });
  }
  else if (act==='gosec'){
    const i = sectionsFor(St.s).findIndex(x=>x.id===b.dataset.sid);
    if (i>-1){ St.sec=i; render(); window.scrollTo({top:0}); }
  }
  else if (act==='cancel-modal'){ St.modal=null; render(); }
  else if (act==='ok-modal'){ if (ModalOK) ModalOK(); }
});
function cssEsc(s){ return String(s).replace(/[^A-Za-z0-9_-]/g, c=>'\\'+c); }
/* refresh one ACS task's rollup chip, counts and group tallies in place */
function patchAcsTask(tk){
  const s = St.s;
  let item = null, sec = null;
  sectionsFor(s).forEach(x => x.items.forEach(i => { if (i.acs === tk){ item = i; sec = x; } }));
  if (!item) return;
  const node = $('#i-'+cssEsc(item.id));
  if (!node) return;
  const r = rollup(s, item), n = itemCounts(s, item);
  node.classList.remove('g1','g2','g3');
  if (r) node.classList.add('g'+r);
  const chips = node.querySelectorAll('.acsh .chip');
  const head = node.querySelector('.acsh');
  if (head){
    const keep = head.querySelector('h3').outerHTML;
    head.innerHTML = keep + '<span class="spacer"></span>' +
      (r? '<span class="chip g'+r+'">'+r+' '+GL[r]+'</span>' : '') +
      '<span class="chip'+(n.done===n.total?' g3':'')+'">'+n.done+'/'+n.total+'</span>';
  }
  node.querySelectorAll('details.grp').forEach(d => {
    const k = (d.dataset.grp||'').split(':')[1];
    const list = (item.els||[]).filter(e => e[0][0] === k);
    const done = list.filter(e => s.grades[elId(tk, e[0])]).length;
    const c = d.querySelector('.cnt');
    if (c){ c.textContent = done+'/'+list.length; c.classList.toggle('ok', done===list.length); }
  });
}
function patchProgress(){
  const pr = progress(St.s);
  const bar = $('.prog i'); if (bar) bar.style.width = pr.pct+'%';
  const m = $('.foot .mini'); if (m) m.textContent = pr.done+'/'+pr.total+' graded';
  const secs = sectionsFor(St.s);
  $$('.nav button').forEach((btn,i)=>{
    const d = secDone(St.s, secs[i]), kp = secKtPending(St.s, secs[i]);
    btn.classList.toggle('done', d);
    const st = btn.querySelector('.st');
    if (st) st.innerHTML = kp ? '<span class="ktdot">'+kp+'</span>' : (d?'✓':'');
  });
}

document.addEventListener('change', e=>{
  const t = e.target;
  if (t.dataset && t.dataset.kc!=null){
    St.s.ktAsked = St.s.ktAsked || {};
    if (t.checked) St.s.ktAsked[t.dataset.kc]=true; else delete St.s.ktAsked[t.dataset.kc];
    t.closest('label').classList.toggle('on', t.checked);
    save();
    const item = t.closest('.item'), bar = item && item.querySelector('.ktbar');
    if (bar){
      const boxes = Array.from(item.querySelectorAll('input[data-kc]'));
      const pend = boxes.filter(x=>!x.checked).length;
      bar.innerHTML = '<span class="chip g2">Knowledge test</span>'+
        (pend? pend+' of '+boxes.length+' required question'+(boxes.length>1?'s':'')+' still to ask' : 'all required questions asked');
    }
    patchProgress();
  }
  else if (t.dataset && t.dataset.chk!=null){
    const id=t.dataset.chk;
    if (t.checked) St.s.checks[id]=true; else delete St.s.checks[id];
    t.closest('label').classList.toggle('on', t.checked);
    save(); patchProgress();
  } else if (t.dataset && t.dataset.q!=null){
    const id=t.dataset.q, i=+t.dataset.qi;
    const arr = St.s.qs[id] || (St.s.qs[id]=[]);
    const k = arr.indexOf(i);
    if (t.checked && k<0) arr.push(i); else if (!t.checked && k>-1) arr.splice(k,1);
    arr.sort((a,b)=>a-b);
    t.closest('label').classList.toggle('on', t.checked);
    const wrap = t.closest('.qbank'), cnt = wrap && wrap.querySelector('.pickcount');
    if (cnt){
      const item = tasksOf(St.s).filter(x=>x.id===id)[0] || {q:[]};
      const need = item.pick||0;
      cnt.textContent = arr.length+' / '+item.q.length+' asked';
      cnt.classList.toggle('ok', need? arr.length>=need : arr.length>0);
    }
    save();
  } else if (t.dataset && t.dataset.sf){
    St[t.dataset.sf] = t.value; render();
  } else if (t.dataset && t.dataset.f){
    St.s[t.dataset.f] = t.value; save();
  }
});
document.addEventListener('input', e=>{
  const t = e.target;
  if (t.dataset && t.dataset.note!=null){
    St.s.notes[t.dataset.note] = t.value; autosize(t); save();
    const row = t.closest('.el'), nb = row && row.querySelector('.nb');
    if (nb) nb.textContent = t.value.trim() ? 'note ✎' : '+ comment';
  }
  else if (t.dataset && t.dataset.f){ St.s[t.dataset.f] = t.value; save(); }
});
/* remember which element groups are open, so grading doesn't collapse them */
document.addEventListener('toggle', e=>{
  const d = e.target;
  if (!d || !d.dataset || !d.dataset.grp) return;
  St.openGrp = St.openGrp || {};
  if (d.open) St.openGrp[d.dataset.grp] = true; else delete St.openGrp[d.dataset.grp];
}, true);

window.addEventListener('beforeunload', e=>{
  if (St.s && St.s.status==='active'){ e.preventDefault(); e.returnValue=''; }
});

let ModalOK = null;
function confirmModal(title, body, ok){
  ModalOK = ok;
  St.modal = '<div class="modal"><div class="box"><h3>'+esc(title)+'</h3><p>'+esc(body)+'</p>'+
    '<div class="row" style="justify-content:flex-end"><button class="btn ghost" data-act="cancel-modal">Cancel</button>'+
    '<button class="btn primary" data-act="ok-modal">Continue</button></div></div></div>';
  render();
}


async function refreshList(){
  const local = lsGet();
  if (!Api.url() || !Api.pin()){ Api.ok = false; render(); return; }
  try {
    const r = await Api.call('list');
    Api.ok = true;
    const byId = {};
    Object.keys(local).forEach(k=>byId[k]=local[k]);
    (r.sessions||[]).forEach(v=>{ if (v && v.id) byId[v.id]=v; });
    St.list = Object.keys(byId).map(k=>byId[k]);
  } catch(e){ Api.ok = false; }
  render();
}

/* ===================== boot ===================== */
render();
(async function boot(){
  const local = lsGet();
  St.list = Object.keys(local).map(k=>local[k]);
  try { St.me.name = localStorage.getItem('epoa.ci') || ''; } catch(e){}
  render();
  await refreshList();
  /* restore queued segments from previous sessions into the playback cache */
  try {
    const rows = await idbAll();
    pendingBanner(rows.length);
    for (const rec of rows){ LocalAudio[rec.seq] = rec.blob; }
  } catch(e){}
  retryPending();
  /* push anything this browser saved while the sheet was unreachable */
  const mine = Object.keys(local).map(k=>local[k]).filter(x=>x && x.status && x.status!=='draft');
  if (Api.ok && mine.length){
    for (const s of mine){
      try { await Api.call('save', {session:s}); } catch(e){ break; }
    }
    await refreshList();
  }
})();
})();

