'use strict';
// Independent game levels informed by Eiken descriptors, not official test questions.
globalThis.READING_LEVELS = Object.freeze([
  {label:'3級',reward:1,key:'reading'},
  {label:'準2級',reward:2,key:'reading2'},
  {label:'2級',reward:3,key:'reading4'},
  {label:'準1級',reward:4,key:'reading5'},
  {label:'1級',reward:5,key:'reading6'}
]);
globalThis.GRADED_READING_BANK = [
  [
    [
      "ai-reading-2-reopen",
      "return to their normal route",
      [
        "wait for a larger bus",
        "return to their normal route",
        "start using the train instead"
      ],
      "For two weeks, a bus could not cross the town bridge because workers were replacing its lights. The driver used another bridge, which added ten minutes to the trip. The workers finished on Friday afternoon and removed the barriers before Monday. The bus company did not change its schedule or buy another vehicle. Passengers were pleased that the buses could finally ___."
    ],
    [
      "ai-reading-2-shade",
      "by planting near the playground",
      [
        "by closing the park in summer",
        "by painting the benches white",
        "by planting near the playground"
      ],
      "A park had plenty of trees near its entrance, but the children’s playground stood in the sun. Many families left at noon because the equipment became too hot. The park manager marked the places where the ground received the most sunlight. She wanted the new trees to shade the play equipment rather than the entrance. The town could meet her goal ___."
    ],
    [
      "ai-reading-2-pump",
      "save the water for dry days",
      [
        "save the water for dry days",
        "keep rain off the school roof",
        "find leaks inside the classrooms"
      ],
      "Rain from the school roof used to flow straight into a drain. The gardening club put a large tank underneath the pipe and added a small tap to it. No one used the tap while it was raining because the soil was already wet. Later, during a week without rain, the club used the tank to water its plants. The change helped students ___."
    ],
    [
      "ai-reading-2-income",
      "even when fewer visitors came",
      [
        "only when the road was closed",
        "even when fewer visitors came",
        "only after the evening market"
      ],
      "A museum sold most of its tickets at the door. In winter, snow sometimes stopped visitors from reaching it. The museum began to sell short online tours as well. People could watch from home, and many did so on the days when the roads were difficult to use. The same rooms were shown in the online tours. The new service let the museum earn money ___."
    ]
  ],
  [
    [
      "ai-reading-4-crossings",
      "account for changes in traffic",
      [
        "assume the rule was ineffective",
        "focus only on the busiest street",
        "account for changes in traffic"
      ],
      "The town reported that collisions had declined after it lowered the speed limit around schools. A transport researcher noticed that a bridge had closed for maintenance at the same time, sending many drivers along a different route. Fewer collisions could therefore reflect fewer journeys rather than safer driving. Before crediting the speed limit, the researcher recommended comparing collision rates with the number of vehicles. This would help the town ___."
    ],
    [
      "ai-reading-4-cooling",
      "consider costs beyond installation",
      [
        "consider costs beyond installation",
        "prioritize the cheapest bid",
        "assume each design lasts equally long"
      ],
      "Two companies offered to upgrade a public pool’s cooling equipment. The first bid was cheaper to install, but replacement parts were costly and the equipment used more power each month. The other bid required more money at the start but included maintenance and consumed less electricity. A committee compared estimated spending over ten years instead of ranking the offers by their initial price. It wanted to ___."
    ],
    [
      "ai-reading-4-library",
      "identify needs the totals concealed",
      [
        "replace observations with opinions",
        "exclude residents living farther away",
        "identify needs the totals concealed"
      ],
      "A city library recorded the same number of visitors before and after extending its weekend hours. At first this looked like evidence that the change had achieved little. Interviews, however, found that some weekend visitors were parents who could never come on weekdays. Some regular visitors had simply switched days. The council collected information about who was visiting and why, not just how many came, to ___."
    ],
    [
      "ai-reading-4-food",
      "move the risk to another group",
      [
        "remove the need for storage",
        "move the risk to another group",
        "make the savings equally available"
      ],
      "A market required food sellers to reserve their stalls a month in advance. This helped managers plan staffing, but farmers could not accurately predict which crops would be ready at that point. An occasional poor harvest meant losing the reservation fee. The manager had described the new rule as reducing uncertainty. Farmers argued that the rule would instead ___, since the market no longer had to deal with late reservations."
    ]
  ],
  [
    [
      "ai-reading-5-report",
      "distinguish compliance from effectiveness",
      [
        "assume all reported improvements are causal",
        "treat enforcement as the sole objective",
        "distinguish compliance from effectiveness"
      ],
      "An energy ordinance required office buildings to submit annual electricity reports. The city initially cited the high reporting rate as evidence of environmental progress. Yet a follow-up analysis found that many owners had reduced consumption before the ordinance, and that some submitted reports without altering their practices. The auditors recommended tracking actual energy intensity over time against comparable buildings. Their proposal sought to ___ rather than dismiss the potential value of disclosure."
    ],
    [
      "ai-reading-5-consult",
      "reconsider whose preferences were recorded",
      [
        "reconsider whose preferences were recorded",
        "interpret all nonresponses as consent",
        "substitute a different policy goal"
      ],
      "Consultants described a public meeting as evidence that residents favored converting a park into a sports complex. Their minutes accurately recorded broad support among those who attended. However, the meeting was held during a weekday and advertised only through local sports clubs. Families that used the park informally were largely absent. The criticism did not challenge the accuracy of the minutes; it asked the city to ___ before treating the results as representative."
    ],
    [
      "ai-reading-5-contract",
      "make the promised accountability meaningful",
      [
        "transfer responsibility to the users",
        "eliminate the need for quality monitoring",
        "make the promised accountability meaningful"
      ],
      "A regional authority contracted out the maintenance of its cycle lanes. The agreement rewarded crews for repairing a specified number of defects, but it did not specify how long a repair should last. Some crews repeatedly filled the same shallow cracks rather than repairing the damaged surface. The authority proposed assessing repairs several months later and making repeat defects count against performance. This revision was intended to ___."
    ],
    [
      "ai-reading-5-gardens",
      "capture benefits that markets overlook",
      [
        "use rent as the only indicator of value",
        "capture benefits that markets overlook",
        "interpret higher demand as a loss"
      ],
      "An appraisal suggested that building private flats would generate more revenue than retaining the district’s community gardens. The appraisal did not account for the gardens’ role in absorbing rainfall or offering residents free space for recreation. These benefits did not produce rent but would be costly to replace. A revised appraisal assigned them explicit estimates alongside the expected rental income to ___, without assuming that development could never be justified."
    ]
  ],
  [
    [
      "ai-reading-6-welfare",
      "interrogate the counterfactual",
      [
        "extrapolate the observed disparity",
        "interrogate the counterfactual",
        "equate participation with causation"
      ],
      "A pilot retrofit program reported substantially lower heating expenditure among participating households than among eligible nonparticipants. Participation, however, was voluntary, and early applicants tended to own better insulated homes and had already joined conservation schemes. The reported disparity was therefore compatible with both a genuine program effect and preexisting differences. A credible evaluation would first ask how the same households would probably have fared in the absence of the intervention. In other words, it would ___ before estimating any savings attributable to the program."
    ],
    [
      "ai-reading-6-durability",
      "reward proxies at the expense of outcomes",
      [
        "reward proxies at the expense of outcomes",
        "erase the incentives built into contracts",
        "resolve the tension between speed and quality"
      ],
      "A regional agency evaluated bridge maintenance contracts by the proportion of repairs completed by their scheduled deadline. Completion rates rose sharply, but inspectors found that contractors had begun prioritizing straightforward cosmetic work and postponing difficult repairs that threatened their scores. The indicator was not submitted dishonestly: the recorded repairs had indeed been completed. The problem was that timely completion, once tied to remuneration, displaced attention from structural durability. The episode illustrates how a seemingly neutral metric can ___."
    ],
    [
      "ai-reading-6-floods",
      "reallocate rather than eliminate vulnerability",
      [
        "neutralize risks regardless of location",
        "replace evidence with precaution",
        "reallocate rather than eliminate vulnerability"
      ],
      "A flood protection scheme increased the height of embankments along a commercial waterfront. Property owners behind the reinforced section saw their insurance premiums fall. Hydrologists later found that the walls now concentrated peak flows in a downstream district whose residents had not been consulted and had little access to flood insurance. Although the project achieved the specified protection standard for the waterfront, the assessment boundary had excluded the most exposed community. The scheme could thus ___, notwithstanding an apparent improvement inside the designated area."
    ],
    [
      "ai-reading-6-equity",
      "make its distributional assumptions explicit",
      [
        "make its distributional assumptions explicit",
        "discard all estimates of aggregate benefit",
        "recast the decision as a technical necessity"
      ],
      "A benefit–cost analysis recommended a road expansion because predicted time savings exceeded construction expenses. Most savings would accrue to commuting drivers, while the demolition and increased noise would affect a small district whose residents rarely drove. The arithmetic was internally consistent, but aggregating gains and losses did not settle whether it was reasonable to impose substantial costs on one group for diffuse benefits elsewhere. A supplementary appraisal traced the effects separately for each group so that the authority could ___ without abandoning quantitative analysis."
    ]
  ]
];
