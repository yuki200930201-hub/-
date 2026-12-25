'use strict';
// English and logical constraints for the compact model. Each scene builds
// evidence first, then derives the key and two incompatible alternatives.
(function(root){
const venues=['science museum','community library','art gallery','sports center','history museum','town hall','visitor center','music school'];
const places=['at the station','beside the river','near the school','in the park','by the market','outside the library'];
const periods=['last spring','last summer','last winter','in September','in March','in June'];
const people=['local students','young musicians','visiting families','first-time visitors','new residents','young athletes'];
const groups=['the town council','the city','the local authority','the district office'];
const projects=['a free bicycle repair service','a weekend bus service','a tool library','a public garden','a cooking class','a mobile clinic','a night market','a music festival'];
const services=['bus routes','public libraries','sports centers','health clinics','local museums','community gardens','recycling centers'];
const capital=s=>s[0].toUpperCase()+s.slice(1);
const scenes=[
  function signs({say,pick,choose,level}){
    const site=pick(venues,'the'),who=pick(people,'help');
    const signs=choose(['a bright yellow star','a small blue boat','a tall green tree','a red bicycle','a purple flower','a large orange sun'],3);
    const objects=choose(['the ticket desk','the reading room','the first aid room','the gift shop','the main office','the meeting room'],3);
    say(['The','Last month the','A team at the'],site,['made a new map for','printed a map to help'],who+'.');
    say('Instead of words, the map used pictures to show where different rooms were.');
    const notes=objects.map((o,i)=>capital(signs[i])+' stood for '+o+'.');
    say(...choose(notes,3));
    say(level===0?'The same pictures were on the doors inside the building.':
      'The staff hoped that even someone who could not read the local language would find the right door.');
    say(['A visitor looking for','A student who needed to find','A guest trying to reach'],objects[0],'had to follow the signs showing ___.');
    return signs.map(s=>'the '+s.slice(2));
  },
  function hours({say,pick,choose,level}){
    const site=pick(venues,'the');
    const days=choose(['Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'],3);
    const [event,need]=pick([
      ['repair bicycles','get a broken bike fixed'],['check old clocks','have a clock checked'],
      ['teach people to draw','learn to draw'],['give music lessons','learn to play an instrument'],
      ['show people how to grow vegetables','learn about growing food']
    ],'to');
    say('Volunteers at the',site,['decided to','offered to','made plans to'],event+'.');
    say('They could use a room on just three days next week.');
    say('At first they chose',days[1]+', but the room will be painted that day.');
    say('On',days[2]+',','the volunteers will be away.');
    say(level?'The only remaining day on the list is '+days[0]+', so the manager has already reserved it for the event.':
      days[0]+' is the only other day on the list. The room is free then.');
    say('Anyone hoping to',need,'should come ___.');
    return days.map(d=>'on '+d);
  },
  function test({say,pick,level}){
    const [item,change,result,key,wrong]=pick([
      ['boxes','put a lid on one box','only the open box had water inside','keep the contents dry','make it easier to carry'],
      ['lamps','put a small mirror behind one lamp','the light with the mirror reached farther','send light farther down the path','make the lamp use less power'],
      ['bags','added soft cloth to one handle','the person with the soft handle felt less pain','make a heavy load more comfortable','make the bag hold more things'],
      ['benches','put a roof over one bench','only the seat under the roof stayed cool','protect people from the sun','make space for more people'],
      ['bottles','wrapped one bottle in a thick towel','the drink in the covered bottle stayed cold longer','slow the warming of the drink','make the bottle easier to fill'],
      ['posters','used larger letters on one poster','people could read the larger letters from farther away','make the message easier to see','fit more words on the paper']
    ],'two');
    say(['A class','A group of students','A team of designers'],['tested two','compared two'],item,pick(places)+'.');
    say('They started with two that were the same size and color. Then they',change+'.');
    say('They wanted to see if this one change would make a difference.');
    say(['They ran the test twice.','They repeated the test the following day.','They tried the same test again a week later.']);
    say('Both times,',result+'.');
    if(level)say('The team kept a written record of each trial so that others could compare the results.');
    say('The results showed that the change could ___.' );
    return [key,wrong,'reduce the cost of making the item'];
  },
  function access({say,pick,level}){
    const site=pick(venues,'the');
    const [who,issue,action,key,other]=pick([
      ['visitors who did not have a phone','the only map was in an app','put paper maps by the door','find their way without a phone','buy a phone at the entrance'],
      ['people who finished work late','the last tour ended at four','added a tour at eight in the evening','visit after their working day','spend less time on each tour'],
      ['visitors with young children','there was no safe place for a baby carriage','set aside a space for baby carriages','leave their carriages in a safe place','rent a carriage for the day'],
      ['visitors who could not hear the guide','all the information was spoken','gave out printed copies of the talk','read what the guide was saying','hear a louder voice through new speakers'],
      ['people with heavy bags','they had to carry everything around','provided free lockers','store their belongings during a visit','send bags home by mail'],
      ['people who could not climb stairs','the only entrance was up several steps','opened a second door at street level','enter without using the stairs','reach the roof in a new elevator']
    ],'from');
    say('The',site,['received a letter from','held a meeting with','got a message from'],who+'.');
    say('They explained that',issue+'.');
    say(['After talking about the problem,','To help these visitors,','After a short discussion,'],'the staff',action+'.');
    say('They asked the group to come back and try the new service. The price of a ticket stayed the same.');
    if(level)say('Several people who had stopped visiting decided to give the place another chance.');
    say('A month later, the group thanked the staff because they could finally ___.');
    return [key,other,'pay less to get in'];
  },
  function route({say,pick,choose,level}){
    const site=pick(venues,'the');
    const paths=choose(['the river path','the old bridge','the market street','the forest road','the station road','the hill path'],3);
    const [what,why]=pick([['a storm','fallen trees'],['a long winter','damage to the road'],['a festival','a large crowd'],['a football game','heavy traffic']]);
    say(['A group of','A small party of'],pick(people),['wanted to walk to the','planned a walk to the'],site+'.');
    say('There were three ways to get there from the bus stop.');
    say('After',what+',',paths[1],'was closed because of',why+'.');
    say('The walk along',paths[2],'took forty minutes. The walk along',paths[0],'took only ten.');
    if(level)say('Everyone agreed that arriving on time was more important than enjoying the view.');
    say('With just twenty minutes left before the tour, the group chose ___.');
    return paths.map(s=>s+' to the '+site);
  },
  function comparison({say,pick,level}){
    const [subject,factor,detail,key,distractor]=pick([
      ['plants','sunlight','the ones near the window grew taller','how light affected the growth of the plants','how often the plants were watered'],
      ['wooden signs','paint','the ones with the new paint kept their color','which paint lasted longer','which type of wood was strongest'],
      ['reusable cups','lids','drinks in cups with lids stayed warm longer','whether a lid could keep heat inside','whether larger cups held more water'],
      ['bus maps','letter size','readers made fewer mistakes with larger letters','how easily passengers could read the names','how many bus routes the city needed'],
      ['bread rolls','wrapping','those wrapped in paper stayed crisp longer','how the packaging affected the bread','how much flour the baker used']
    ]);
    say(['A school','A small business','A science club'],['carried out a test using','organized a study of'],subject+'.');
    say('The team made two equal groups. The only difference between them was the',factor+'.');
    say('Everything else was kept the same in both groups. At the end of the test, the team found that',detail+'.');
    if(level>1)say('To check that this was more than a chance result, the researchers repeated the procedure with a fresh set of samples.');
    say('The report gave no information about prices or production costs. The main purpose of the test was to find out ___.');
    return [key,distractor,'which design would cost less to produce'];
  },
  function survey({say,pick,level}){
    const project=pick(projects,'for');
    const [channel,missing,key]=pick([
      ['an online survey','residents without reliable internet access','include people who rarely go online'],
      ['a meeting at noon on a weekday','people working during the day','reach residents with daytime jobs'],
      ['a questionnaire in a single language','newcomers who spoke other languages','offer the questions in several languages'],
      ['a poll at the local college','residents outside the student population','ask people beyond the college community'],
      ['a form sent only to homeowners','families renting their homes','seek the opinions of tenants as well']
    ]);
    say(capital(pick(groups)),['proposed','announced plans for','suggested'],project,pick(periods)+'.');
    say('To measure public support, officials used',channel+'.');
    say(['Most of the participants','Nearly all those who responded','About nine out of ten respondents'],'supported the idea.');
    say(['Officials planned to use the result to make a final decision.',
      'The council intended to use these findings to decide whether to proceed.',
      'A local paper reported that the proposal had won widespread public approval.']);
    say('However,',missing,'had little opportunity to take part.');
    if(level>2)say('Although every response had been counted accurately, the procedure systematically excluded a potentially significant part of the population.');
    if(level>3)say('A larger sample drawn through precisely the same channel would not necessarily resolve that discrepancy.');
    if(level>2&&pick(['sample','remedy'])==='sample'){
      say('The chief limitation of this evidence concerns ___.');
      return ['how well the sample represents the population','the accuracy of the recorded vote totals','the financial feasibility of collecting responses'];
    }
    say('Before claiming that the results reflected the views of the whole town, the organizers needed to ___.');
    return [key,'count the original responses a second time','ask only the strongest supporters to reply'];
  },
  function evidence({say,pick,level}){
    const [program,outcome,change,key,wrong]=pick([
      ['a home insulation program','heating bills fell','the weather was unusually mild','take weather conditions into account','assume that fuel prices had doubled'],
      ['a new cycle path','more people rode bicycles','a nearby railway station closed for repairs','consider the temporary loss of train service','ignore changes in transport options'],
      ['a library advertising campaign','attendance rose','a popular author gave a series of free talks','separate the effect of the special events','assume the visiting author drew no new readers'],
      ['a discount on bus tickets','more passengers used the buses','the city sharply increased parking fees','allow for the higher cost of driving','treat parking costs as constant'],
      ['a campaign against food waste','less waste was collected','a large restaurant closed permanently','account for the loss of a major source of waste','assume that every restaurant stayed open'],
      ['a program to reduce water use','household consumption declined','heavy rain made garden watering unnecessary','consider the influence of rainfall','assume that gardens required more water']
    ]);
    say(capital(pick(groups)),['introduced','launched','provided funding for'],program,pick(periods)+'.');
    say('When',outcome+',',['officials immediately credited the new policy.','a newspaper attributed the improvement to the new measure.','the mayor described the policy as a clear success.']);
    say('However, during the same period,',change+'.');
    say('The original report simply compared the figures for the year before the policy began with those for the following year.');
    if(level>2)say('It offered no estimate of what would have happened under those circumstances without the intervention.');
    if(level>3)say('The observed trend was therefore consistent with distinct explanations that the available evidence could not disentangle.');
    say('To judge how much of the change was due to the policy itself, researchers would need to ___.');
    return [key,wrong,'attribute the entire change to the policy'];
  },
  function indicator({say,pick,level}){
    const [work,measure,shortcut,harm,key]=pick([
      ['road repairs','jobs completed each week','filled the same holes repeatedly','the repairs rarely survived heavy rain','measure the durability of repairs'],
      ['a telephone help service','calls answered per hour','ended calls as quickly as possible','many callers had to return with the same problem','track whether problems were actually resolved'],
      ['a recycling program','the weight of material collected','accepted loads mixed with ordinary rubbish','much of the material could not be reused','measure how much material was recovered'],
      ['a tree planting project','the number of trees planted','spent less time watering young trees','few of the trees survived the summer','check how many trees remained alive'],
      ['a training scheme','the number of certificates awarded','made the final tests easier','graduates struggled to perform basic tasks','assess practical skills after graduation']
    ]);
    say(capital(pick(groups)),['changed the way it paid for','revised its contract for','adopted a new payment system for'],work+'.');
    say('Bonuses depended entirely on',measure+'.');
    say('In response, staff',shortcut+'.');
    say('The figures improved, but',harm+'.');
    say(['An independent review of the work found no errors in the official records.',
      'An audit showed that every figure submitted by the staff was correct.',
      'Independent reviewers confirmed that the published figures had been recorded accurately.']);
    if(level>2)say('Rather, the incentive had encouraged behavior that satisfied the formal requirement while undermining the underlying objective.');
    if(level>3)say('The reviewers proposed retaining an incentive while changing the criterion on which payment was contingent.');
    if(level>2&&pick(['explain','act'])==='explain'){
      say('The unexpected outcome can best be explained by ___.');
      return ['a gap between the target and the actual goal','a deliberate distortion of the published data','a failure to respond to financial incentives'];
    }
    say('To bring the reward closer to the intended result, the next contract should ___.');
    return [key,'increase the bonus for the existing target','audit the same figures more frequently'];
  },
  function distribution({say,pick,level}){
    const [policy,gain,cost,key]=pick([
      ['a bypass','central streets became quieter','traffic noise increased near a housing estate','the acoustic burden on outlying households'],
      ['a new flood barrier','shops beside the river suffered less damage','flooding became more frequent downstream','the additional risk to downstream communities'],
      ['a change to delivery schedules','daytime congestion declined','residents near the depot lost sleep','the effect of night deliveries on neighbors'],
      ['a waterfront development','local businesses attracted more customers','higher rents forced several families to move','the displacement of existing residents'],
      ['a new express bus route','travel times between major stations fell','people at smaller stops lost their only direct service','the reduced access for passengers at minor stops']
    ]);
    say(['A public report on','An official assessment of','The first evaluation of'],policy,'described the project as a success.');
    say(['The authors noted that','The report highlighted the fact that','Its central finding was that'],gain+'.');
    say(['What the report failed to mention was that','A subsequent survey also revealed that','However, a separate investigation found that'],cost+'.');
    say('The original figures were accurate within the narrow area covered by the initial study.');
    if(level>2)say('Yet the boundary of the assessment had been drawn in a way that concealed an important consequence elsewhere.');
    if(level>3)say('Acknowledging that consequence would not, in itself, establish that the intervention was unjustified.');
    say('A more complete account would retain the reported benefits but also consider ___.');
    return [key,'only the initial financial estimates','the same benefits counted a second time'];
  },
  function denominator({say,pick,level}){
    const [what,unit,rate]=pick([
      ['complaints about bus delays','passenger journeys','complaints per journey'],
      ['injuries on cycle paths','bicycle trips','injuries per trip'],
      ['errors in medical records','records examined','errors per record examined'],
      ['late deliveries','orders placed','the share of orders delivered late'],
      ['damaged books','books borrowed','the proportion of borrowed books damaged']
    ]);
    const [trend,change,total,key]=pick([
      ['increased','by twenty percent','doubled','went down'],
      ['declined','by twenty percent','fell by half','went up'],
      ['increased','by fifty percent','rose by fifty percent','stayed the same']
    ]);
    say(['The annual report','A preliminary review','An independent survey'],'found that the number of',what,trend,change,'over the previous year.');
    say('During the same period, the total number of',unit,total+'.');
    say('Both sets of figures covered exactly the same population, and the reporting rules remained unchanged. A committee wanted to know how the two changes were related.');
    if(level>2)say('The report gave considerable prominence to the absolute count, whereas the committee was interested in the rate relative to exposure.');
    if(level>3)say('Conflating these measures could lead to an unwarranted inference about the relative frequency of the problem.');
    say('Taken together, the figures establish that',rate,'___.');
    return [key,...['went up','went down','stayed the same'].filter(s=>s!==key)];
  },
  function selection({say,pick,level}){
    const [action,indicator,difference,key]=pick([
      ['a job training course','employment rates','more work experience','prior employment histories'],
      ['a reading workshop','scores on a comprehension test','higher scores on earlier literacy tests','initial reading ability'],
      ['a business mentoring program','annual sales','higher revenues','sales before enrollment'],
      ['an exercise program','scores on a fitness test','more experience in competitive sports','previous athletic activity'],
      ['a nutrition course','ratings of dietary quality','healthier eating habits','dietary patterns before the course']
    ]);
    say(['An evaluation of','A widely cited study of','An internal assessment of'],action,'compared volunteers with eligible residents who had chosen not to participate.');
    say(['Participants subsequently recorded higher','One year later, the participants had higher','By the end of the study, volunteers had higher'],indicator+'.');
    say(['An examination of earlier records, however, showed that','However, the investigators later discovered that','A review of the baseline data revealed that'], 'those who volunteered typically had',difference,'even before enrollment.');
    say('The precise size of the difference after the program was therefore insufficient to establish its impact.');
    if(level>3)say('The issue concerned the credibility of the comparison group, rather than the precision with which either outcome had been measured.');
    if(pick(['conclusion','comparison'])==='conclusion'){
      say('The evidence leaves open the possibility that ___.');
      return ['some of the advantage existed from the outset','the volunteers had initially been at a disadvantage','every eligible resident completed the program'];
    }
    say('A more informative comparison would match participants and nonparticipants on ___.');
    return [key,'their eventual results alone','their willingness to enroll in the same program'];
  }
];
const allowed=[[0,1,2,3,4,5],[0,1,2,3,4,5],[5,6,7,8,9,10],[6,7,8,9,10,11],[6,7,8,9,10,11]];
function compose(decode,level,recent,random=Math.random){
  const parts=[];
  function pick(items,prefix=''){
    const context=parts.slice(-3).join(' ')+' '+prefix;
    return items[decode(level,context,items.map(item=>Array.isArray(item)?item[0]:item),random)];
  }
  function choose(items,n){
    const left=items.slice();
    return Array.from({length:n},()=>left.splice(left.indexOf(pick(left)),1)[0]);
  }
  function say(...tokens){for(const token of tokens)parts.push(Array.isArray(token)?pick(token):token);}
  const available=allowed[level].filter(i=>!recent.includes(i));
  const topic=available[Math.floor(random()*available.length)];
  const choices=scenes[topic]({say,pick,choose,level});
  return {topic,passage:parts.join(' '),choices,answer:choices[0]};
}
root.TownReadingScenes={compose};
})(globalThis);
