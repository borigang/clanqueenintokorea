// 🟢 초급 · 시간을 맞추는 시계공 — 시제·동사 형태 어법 문제 은행 (유형 7개 × 난이도 3단계, 고르게 출제)
// o[0]이 정답 (게임에서 섞어서 보여줌). k = 문장 속 단서, e = 해설, fx = 시계 연출
export const POINTS = {
  A: "시간·조건 부사절",
  B: "현재완료 vs 과거",
  C: "과거완료",
  D: "가정법 과거완료",
  E: "I wish · as if 가정법",
  F: "조동사 + have p.p.",
  G: "시제 + 수동태",
  X: "보스 · 복합 시제",
};

export const TENSE = [
  // A. 시간·조건 부사절 현재형
  { p: "A", lv: 1, s: "I will call you as soon as I ____ at the station.", o: ["arrive", "will arrive", "arrived", "would arrive"], k: "as soon as", e: "시간 부사절(as soon as)에서는 미래의 일도 현재형으로 씁니다.", fx: "now" },
  { p: "A", lv: 1, s: "If it ____ tomorrow, the field trip will be canceled.", o: ["rains", "will rain", "rained", "would rain"], k: "If", e: "조건 부사절(if)은 미래(tomorrow)라도 현재형. 주절에만 will.", fx: "now" },
  { p: "A", lv: 1, s: "We won't start the meeting until everyone ____.", o: ["arrives", "will arrive", "arrived", "would arrive"], k: "until", e: "until이 이끄는 시간 부사절 → 현재형 arrives.", fx: "now" },
  { p: "A", lv: 1, s: "Once you ____ the form, please hand it to the teacher.", o: ["complete", "will complete", "completed", "would complete"], k: "Once", e: "once(일단 ~하면)도 시간·조건 부사절 → 현재형.", fx: "now" },
  { p: "A", lv: 1, s: "As long as you ____ hard, you will pass the exam.", o: ["study", "will study", "studied", "would study"], k: "As long as", e: "as long as(~하는 한)는 조건 부사절 → 현재형.", fx: "now" },
  { p: "A", lv: 2, s: "Do you know when the results ____ announced? I'm so nervous.", o: ["will be", "are", "were", "have been"], k: "know when", e: "함정! when절이 know의 목적어(명사절)이면 미래는 will을 그대로 씁니다.", fx: "now" },
  { p: "A", lv: 2, s: "I wonder if he ____ to the party next Saturday.", o: ["will come", "comes", "came", "has come"], k: "wonder if", e: "if절이 wonder의 목적어(명사절, ~인지) → 미래 will 사용.", fx: "now" },
  { p: "A", lv: 2, s: "By the time you ____ this letter, I will be on a plane to Seoul.", o: ["read", "will read", "have read", "would read"], k: "By the time", e: "by the time(~할 무렵)은 시간 부사절 → 현재형 read.", fx: "now" },
  { p: "A", lv: 2, s: "Unless the price ____ down soon, we'll have to give up the trip.", o: ["goes", "will go", "went", "has gone"], k: "Unless", e: "unless(~하지 않는다면)는 조건 부사절 → 현재형.", fx: "now" },
  { p: "A", lv: 2, s: "Text me the moment the package ____. I've been waiting all week.", o: ["arrives", "will arrive", "arrived", "would arrive"], k: "the moment", e: "the moment(~하자마자)는 시간 부사절 접속사 → 현재형.", fx: "now" },

  { p: "A", lv: 3, s: "The manager will decide whether the project ____ next month after reviewing the budget.", o: ["will continue", "continued", "had continued", "would have continued"], k: "decide whether", e: "whether절이 decide의 목적어(명사절, ~인지) → 미래는 will을 그대로 씁니다.", fx: "now" },
  { p: "A", lv: 3, s: "I'll lend you the book after I ____ reading it this weekend.", o: ["have finished", "will have finished", "will finish", "had finished"], k: "after", e: "시간 부사절(after)에서는 미래완료 대신 현재완료 have p.p.를 씁니다.", fx: "now" },
  { p: "A", lv: 3, s: "Scientists cannot predict exactly when the volcano ____ again.", o: ["will erupt", "erupted", "had erupted", "would have erupted"], k: "predict exactly when", e: "when절이 predict의 목적어(명사절, 언제 ~할지) → 미래 will erupt.", fx: "now" },
  { p: "A", lv: 3, s: "Take an umbrella with you in case it ____ later this afternoon.", o: ["rains", "will rain", "would rain", "has rained"], k: "in case", e: "in case(~할 경우에 대비해)는 조건 부사절 → 미래라도 현재형 rains.", fx: "now" },

  // B. 현재완료 vs 과거
  { p: "B", lv: 1, s: "I ____ my phone yesterday, so I can't text you.", o: ["lost", "have lost", "had lost", "lose"], k: "yesterday", e: "yesterday처럼 명백한 과거 시점 부사 → 단순 과거. 현재완료 불가.", fx: "past" },
  { p: "B", lv: 1, s: "She ____ in Busan since she was ten.", o: ["has lived", "lived", "lives", "had lived"], k: "since", e: "since + 과거 시점 → 과거부터 지금까지 계속: 현재완료.", fx: "perf" },
  { p: "B", lv: 1, s: "We ____ each other for five years now, and we're still best friends.", o: ["have known", "knew", "know", "had known"], k: "for five years now", e: "for + 기간 + now(지금까지 계속) → 현재완료.", fx: "perf" },
  { p: "B", lv: 1, s: "The Korean War ____ out in 1950.", o: ["broke", "has broken", "had broken", "breaks"], k: "in 1950", e: "역사적 사실·과거 연도 → 단순 과거.", fx: "past" },
  { p: "B", lv: 1, s: "Two years ago, my family ____ to a new apartment.", o: ["moved", "has moved", "had moved", "moves"], k: "ago", e: "ago는 과거 시점 → 현재완료와 함께 쓸 수 없음.", fx: "past" },
  { p: "B", lv: 2, s: "Minsu isn't here. He ____ to the library, but he'll be back soon.", o: ["has gone", "went", "had gone", "goes"], k: "isn't here", e: "has gone = 가 버려서 지금 여기 없음(결과). 현재 상황과 연결.", fx: "perf" },
  { p: "B", lv: 2, s: "I ____ that movie three times. I know every line by heart.", o: ["have seen", "saw", "had seen", "see"], k: "know every line", e: "지금까지의 경험(세 번) → 현재완료.", fx: "perf" },
  { p: "B", lv: 2, s: "I ____ the report just now, so I'll send it to you.", o: ["finished", "have finished", "had finished", "finish"], k: "just now", e: "just now(방금 전)는 과거 시점 → 과거형. (just '막'은 현재완료)", fx: "past" },
  { p: "B", lv: 2, s: "Ever since the new library opened, students ____ there every weekend.", o: ["have studied", "studied", "had studied", "will study"], k: "Ever since", e: "ever since(~ 이후로 줄곧) → 현재완료.", fx: "perf" },
  { p: "B", lv: 2, s: "How long ____ you studied English? — Since elementary school.", o: ["have", "did", "do", "had"], k: "Since elementary school", e: "How long + 계속 → 현재완료 have p.p.", fx: "perf" },

  { p: "B", lv: 3, s: "It ____ five years since we last met at the reunion.", o: ["has been", "had been", "will be", "was being"], k: "since we last met", e: "It has been + 기간 + since + 과거: ~한 지 …가 되었다 → 현재완료.", fx: "perf" },
  { p: "B", lv: 3, s: "When ____ you start learning the guitar? — About three years ago.", o: ["did", "have", "had", "do"], k: "About three years ago", e: "When(언제)은 특정 과거 시점을 묻는 의문사 → 현재완료와 쓸 수 없고 과거 did.", fx: "past" },
  { p: "B", lv: 3, s: "This is the best pizza I ____ in my whole life.", o: ["have ever eaten", "had ever eaten", "am ever eating", "was ever eating"], k: "This is the best", e: "최상급(the best) + 지금까지의 경험 → 현재완료 have ever p.p.", fx: "perf" },
  { p: "B", lv: 3, s: "Since I moved to this town last spring, I ____ three close friends.", o: ["have made", "had made", "make", "was making"], k: "Since I moved", e: "since절은 과거(moved), 주절은 그때부터 지금까지 → 현재완료 have made.", fx: "perf" },

  // C. 과거완료
  { p: "C", lv: 1, s: "When I got to the theater, the movie ____.", o: ["had already started", "has already started", "already starts", "would start"], k: "When I got", e: "도착(과거)보다 먼저 시작 → 대과거 had p.p.", fx: "back2" },
  { p: "C", lv: 1, s: "She realized that she ____ her wallet at home.", o: ["had left", "has left", "leaves", "would leave"], k: "realized", e: "깨달은 것(과거)보다 두고 온 것이 먼저 → had p.p.", fx: "back2" },
  { p: "C", lv: 1, s: "He said that he ____ the novel twice before.", o: ["had read", "has read", "reads", "will read"], k: "said", e: "said(과거) 기준 그 이전의 경험 → 과거완료.", fx: "back2" },
  { p: "C", lv: 1, s: "Before he joined the team, he ____ soccer for six years.", o: ["had played", "has played", "plays", "will play"], k: "Before he joined", e: "입단(과거) 이전 6년간 → 과거완료(계속).", fx: "back2" },
  { p: "C", lv: 2, s: "The ground was wet in the morning. It ____ all night.", o: ["had rained", "has rained", "rains", "would rain"], k: "was wet", e: "젖어 있던 아침(과거)보다 먼저 밤새 비 → had p.p.", fx: "back2" },
  { p: "C", lv: 2, s: "I didn't recognize her at first. She ____ a lot since high school.", o: ["had changed", "has changed", "changes", "will change"], k: "didn't recognize", e: "알아보지 못한 시점(과거)까지의 변화 → 과거완료.", fx: "back2" },
  { p: "C", lv: 2, s: "By the time the firefighters arrived, the house ____ down completely.", o: ["had burned", "has burned", "burns", "will burn"], k: "By the time the firefighters arrived", e: "도착(과거) 무렵 이미 다 탄 상태 → had p.p.", fx: "back2" },
  { p: "C", lv: 2, s: "The teacher was upset because nobody ____ the assignment.", o: ["had done", "has done", "does", "will do"], k: "was upset", e: "화가 난 것(과거)의 원인이 그 이전 → 과거완료.", fx: "back2" },
  { p: "C", lv: 2, s: "It was the first time I ____ such a beautiful sunset.", o: ["had seen", "have seen", "see", "will see"], k: "It was the first time", e: "It was the first time + 과거완료 (It is → 현재완료).", fx: "back2" },
  { p: "C", lv: 2, s: "Jane missed the train. She ____ to set her alarm the night before.", o: ["had forgotten", "has forgotten", "forgets", "will forget"], k: "the night before", e: "놓친 것(과거)보다 전날 밤 → 대과거.", fx: "back2" },

  { p: "C", lv: 3, s: "She ____ for two hours when the bus finally came.", o: ["had been waiting", "has been waiting", "is waiting", "will be waiting"], k: "when the bus finally came", e: "버스가 온 과거 시점까지 계속 진행 중 → 과거완료진행 had been -ing.", fx: "back2" },
  { p: "C", lv: 3, s: "Hardly ____ the room when the phone started ringing.", o: ["had I entered", "I had entered", "have I entered", "I have entered"], k: "Hardly", e: "Hardly + had + 주어 + p.p. ~ when + 과거: ~하자마자 …했다 (부정어 도치).", fx: "back2" },
  { p: "C", lv: 3, s: "No sooner ____ the game started than it began to pour.", o: ["had", "has", "was", "is"], k: "No sooner", e: "No sooner had + 주어 + p.p. ~ than + 과거: ~하자마자 …했다.", fx: "back2" },
  { p: "C", lv: 3, s: "I finally returned the novel that I ____ from the library a month before.", o: ["had borrowed", "have borrowed", "borrow", "will borrow"], k: "a month before", e: "반납한 것(과거)보다 '그 한 달 전'에 빌림 → 대과거 had p.p.", fx: "back2" },

  // D. 가정법 과거완료 (+혼합)
  { p: "D", lv: 1, s: "If I ____ harder, I would have passed the test.", o: ["had studied", "studied", "have studied", "would study"], k: "would have passed", e: "주절 would have p.p. → 과거 사실 반대: If + had p.p.", fx: "mirror" },
  { p: "D", lv: 1, s: "If she had left earlier, she ____ the train.", o: ["would have caught", "would catch", "will catch", "had caught"], k: "had left", e: "If절 had p.p. → 주절 would have p.p.", fx: "mirror" },
  { p: "D", lv: 2, s: "Without your help last week, I ____ the project on time.", o: ["couldn't have finished", "can't finish", "didn't finish", "haven't finished"], k: "last week", e: "Without(~가 없었다면) + 과거 일 → 가정법 과거완료.", fx: "mirror" },
  { p: "D", lv: 2, s: "____ I known the truth, I would have told you.", o: ["Had", "If", "Have", "Did"], k: "would have told", e: "If I had known → if 생략 도치: Had I known.", fx: "mirror" },
  { p: "D", lv: 3, s: "If he had taken the medicine yesterday, he ____ better now.", o: ["would feel", "would have felt", "will feel", "had felt"], k: "now", e: "혼합가정법: 과거(어제) 가정 + 현재(now) 결과 → would + 동사원형.", fx: "mirror" },
  { p: "D", lv: 3, s: "If we ____ the map this morning, we wouldn't be lost now.", o: ["had brought", "brought", "have brought", "would bring"], k: "this morning", e: "혼합가정법: 과거(this morning) 사실 반대 → had p.p.", fx: "mirror" },
  { p: "D", lv: 2, s: "But for the seatbelt, the driver ____ seriously injured in yesterday's accident.", o: ["would have been", "would be", "will be", "had been"], k: "yesterday's", e: "But for(~가 없었다면) + 과거 사건 → would have p.p.", fx: "mirror" },
  { p: "D", lv: 2, s: "I was too busy. Otherwise, I ____ to your concert.", o: ["would have gone", "would go", "will go", "had gone"], k: "was too busy", e: "Otherwise(그렇지 않았다면) + 과거 → would have p.p.", fx: "mirror" },
  { p: "D", lv: 1, s: "If it had not been for the doctor, the patient ____ last night.", o: ["would have died", "would die", "will die", "had died"], k: "had not been", e: "If it had not been for ~ → 주절 would have p.p.", fx: "mirror" },
  { p: "D", lv: 3, s: "If the team ____ the final last year, they would be famous today.", o: ["had won", "won", "have won", "would win"], k: "last year", e: "혼합가정법: 과거(last year) + 현재(today) → If + had p.p.", fx: "mirror" },

  { p: "D", lv: 1, s: "If he ____ the alarm, he would not have missed the flight.", o: ["had heard", "heard", "has heard", "hears"], k: "would not have missed", e: "주절이 would have p.p. → 과거 사실 반대: If + had p.p.", fx: "mirror" },
  { p: "D", lv: 3, s: "____ it not been for your advice, I would have made a huge mistake.", o: ["Had", "Were", "If", "Has"], k: "would have made", e: "If it had not been for ~ → if 생략 도치: Had it not been for ~.", fx: "mirror" },
  { p: "D", lv: 3, s: "If I were you, I ____ that job offer yesterday.", o: ["would have accepted", "would accept", "will accept", "had accepted"], k: "yesterday", e: "If I were you(현재·일반적 가정) + 어제 일의 결과 → would have p.p.", fx: "mirror" },

  // E. I wish / as if / It's time
  { p: "E", lv: 1, s: "I wish I ____ taller. Then I could reach the top shelf.", o: ["were", "am", "had been", "will be"], k: "could reach", e: "현재 사실의 반대 소망 → I wish + 과거(were).", fx: "mirror" },
  { p: "E", lv: 1, s: "I wish I ____ to the concert last night. Everyone says it was amazing.", o: ["had gone", "went", "go", "would go"], k: "last night", e: "과거 사실의 반대 소망 → I wish + had p.p.", fx: "mirror" },
  { p: "E", lv: 2, s: "He talks as if he ____ everything about history, but he doesn't.", o: ["knew", "knows", "had known", "will know"], k: "but he doesn't", e: "현재 사실 반대 → as if + 과거.", fx: "mirror" },
  { p: "E", lv: 2, s: "She looked as if she ____ a ghost the night before.", o: ["had seen", "saw", "sees", "has seen"], k: "the night before", e: "주절보다 앞선 과거 → as if + had p.p.", fx: "mirror" },
  { p: "E", lv: 2, s: "I wish I ____ that rude comment to my friend yesterday.", o: ["hadn't made", "didn't make", "don't make", "won't make"], k: "yesterday", e: "어제(과거)의 후회 → I wish + had p.p.", fx: "mirror" },
  { p: "E", lv: 2, s: "If only I ____ more time now! I have three exams tomorrow.", o: ["had", "have", "had had", "will have"], k: "now", e: "If only + 과거 → 현재 사실의 반대 소망.", fx: "mirror" },
  { p: "E", lv: 3, s: "It's time you ____ to bed. It's already midnight.", o: ["went", "go", "had gone", "will go"], k: "It's time", e: "It's time + 주어 + 과거동사 (진작 했어야 할 일).", fx: "mirror" },
  { p: "E", lv: 3, s: "He acted as though nothing ____, even though he had broken the vase.", o: ["had happened", "happens", "has happened", "would happen"], k: "had broken", e: "주절(acted)보다 앞선 일 → as though + had p.p.", fx: "mirror" },
  { p: "E", lv: 1, s: "I wish you ____ here with me right now.", o: ["were", "are", "had been", "will be"], k: "right now", e: "지금(right now) 사실의 반대 → I wish + were.", fx: "mirror" },
  { p: "E", lv: 3, s: "Now she wishes she ____ her parents' advice when she was younger.", o: ["had followed", "followed", "follows", "would follow"], k: "when she was younger", e: "어렸을 때(과거) 일에 대한 후회 → had p.p.", fx: "mirror" },

  { p: "E", lv: 1, s: "I wish I ____ how to swim. Then I could join you at the beach.", o: ["knew", "know", "have known", "will know"], k: "Then I could join", e: "지금 수영을 못 하는 현실의 반대 소망 → I wish + 과거 knew.", fx: "mirror" },
  { p: "E", lv: 3, s: "It's high time the city ____ action on air pollution.", o: ["took", "takes", "has taken", "will take"], k: "It's high time", e: "It's high time + 주어 + 과거동사: 진작 ~했어야 할 때다.", fx: "mirror" },
  { p: "E", lv: 3, s: "She speaks Korean as if she ____ in Seoul all her life, but she came here only last year.", o: ["had lived", "has lived", "lives", "will live"], k: "but she came here only last year", e: "지금까지 평생 산 것처럼(실제로는 아님) → 이전의 일에 대한 가정: as if + had p.p.", fx: "mirror" },

  // F. 조동사 + have p.p.
  { p: "F", lv: 1, s: "The streets are wet. It ____ last night.", o: ["must have rained", "should have rained", "can't have rained", "must rain"], k: "streets are wet", e: "must have p.p. = ~했음에 틀림없다 (과거 강한 추측).", fx: "ques" },
  { p: "F", lv: 2, s: "You ____ me earlier! Now it's too late to fix the error.", o: ["should have told", "must have told", "can't have told", "should tell"], k: "too late", e: "should have p.p. = ~했어야 했는데 (안 했다, 후회·비난).", fx: "ques" },
  { p: "F", lv: 2, s: "She ____ the letter. She was in the hospital the whole week.", o: ["can't have written", "must have written", "should have written", "needn't write"], k: "in the hospital the whole week", e: "can't have p.p. = ~했을 리가 없다.", fx: "ques" },
  { p: "F", lv: 2, s: "I can't find my keys anywhere. I ____ them on the bus.", o: ["may have left", "should have left", "can't have left", "must leave"], k: "can't find", e: "may have p.p. = ~했을지도 모른다 (약한 추측).", fx: "ques" },
  { p: "F", lv: 3, s: "You ____ bought so much food. Only three people came.", o: ["needn't have", "must have", "can't have", "should have"], k: "Only three people came", e: "needn't have p.p. = ~할 필요가 없었는데 (했다).", fx: "ques" },
  { p: "F", lv: 1, s: "Jisu looks so happy. She ____ the audition.", o: ["must have passed", "should have passed", "can't have passed", "must pass"], k: "looks so happy", e: "현재 근거로 과거를 강하게 추측 → must have p.p.", fx: "ques" },
  { p: "F", lv: 2, s: "I failed the exam. I ____ harder.", o: ["should have studied", "must have studied", "can't have studied", "may study"], k: "failed", e: "실패에 대한 후회 → should have p.p.", fx: "ques" },
  { p: "F", lv: 3, s: "Tom ____ the window. He was with me all morning.", o: ["can't have broken", "must have broken", "should have broken", "may break"], k: "with me all morning", e: "알리바이 → can't have p.p. (~했을 리 없다).", fx: "ques" },
  { p: "F", lv: 1, s: "All the lights are off. They ____ to bed already.", o: ["must have gone", "should have gone", "can't have gone", "must go"], k: "lights are off", e: "불이 꺼짐 → 이미 잤음에 틀림없다: must have p.p.", fx: "ques" },
  { p: "F", lv: 3, s: "We ____ a taxi. The bus took two hours and we were late.", o: ["should have taken", "must have taken", "can't have taken", "should take"], k: "we were late", e: "지각에 대한 후회 → should have p.p.", fx: "ques" },

  { p: "F", lv: 1, s: "He looks really tired. He ____ up late last night.", o: ["must have stayed", "should have stayed", "can't have stayed", "must stay"], k: "looks really tired", e: "지금 피곤해 보임 → 어젯밤 늦게까지 깨어 있었음에 틀림없다: must have p.p.", fx: "ques" },
  { p: "F", lv: 3, s: "You ____ have come all the way to pick me up. I could have taken a taxi.", o: ["needn't", "must", "can't", "should"], k: "I could have taken a taxi", e: "needn't have p.p. = 굳이 ~할 필요가 없었는데 (실제로는 했다).", fx: "ques" },
  { p: "F", lv: 3, s: "He ____ have known about the quiz, or he would have studied for it.", o: ["can't", "must", "should", "needn't"], k: "or he would have studied", e: "알았다면 공부했을 것 → 알았을 리가 없다: can't have p.p.", fx: "ques" },

  // G. 시제 + 수동태
  { p: "G", lv: 1, s: "The bridge ____ in 1990.", o: ["was built", "built", "has been built", "is building"], k: "in 1990", e: "다리는 '지어지는' 대상 + 과거 연도 → 과거 수동 was p.p.", fx: "gear" },
  { p: "G", lv: 1, s: "A new gym ____ at our school right now.", o: ["is being built", "is building", "has built", "builds"], k: "right now", e: "지금 지어지는 중 → 진행 수동 is being p.p.", fx: "gear" },
  { p: "G", lv: 1, s: "The winners ____ next Monday.", o: ["will be announced", "will announce", "are announcing", "announced"], k: "next Monday", e: "우승자는 '발표되는' 대상 + 미래 → will be p.p.", fx: "gear" },
  { p: "G", lv: 1, s: "English ____ in many countries around the world.", o: ["is spoken", "speaks", "is speaking", "has spoken"], k: "in many countries", e: "언어는 '말해지는' 대상, 일반적 사실 → is p.p.", fx: "gear" },
  { p: "G", lv: 1, s: "The meeting ____ by heavy snow yesterday.", o: ["was delayed", "delayed", "has delayed", "is delaying"], k: "by heavy snow", e: "by + 행위자 + yesterday → 과거 수동.", fx: "gear" },
  { p: "G", lv: 2, s: "The thief ____ yet, so the police are still searching.", o: ["hasn't been caught", "hasn't caught", "wasn't catching", "didn't catch"], k: "yet", e: "도둑은 '잡히는' 대상 + yet → 현재완료 수동.", fx: "gear" },
  { p: "G", lv: 2, s: "When we arrived, the dinner ____.", o: ["had already been served", "had already served", "has been served", "is served"], k: "When we arrived", e: "도착 이전 + 저녁은 '차려지는' 대상 → had been p.p.", fx: "gear" },
  { p: "G", lv: 2, s: "My bike ____! I need to take the bus today.", o: ["has been stolen", "has stolen", "is stealing", "steals"], k: "I need to take the bus today", e: "도난당한 결과가 지금까지 → 현재완료 수동.", fx: "gear" },
  { p: "G", lv: 2, s: "The road ____ for three weeks, so drivers must take a detour.", o: ["has been closed", "has closed", "closed", "was closing"], k: "for three weeks", e: "3주째 계속 폐쇄된 상태 → has been p.p.", fx: "gear" },
  { p: "G", lv: 2, s: "The patient ____ to another hospital when his family arrived.", o: ["was being moved", "was moving", "has moved", "moves"], k: "when his family arrived", e: "그때 옮겨지는 중이었다 → 과거진행 수동 was being p.p.", fx: "gear" },
  { p: "G", lv: 3, s: "By next year, the new subway line ____.", o: ["will have been completed", "will have completed", "has been completed", "is completing"], k: "By next year", e: "미래 시점(next year)까지 완료 + 노선은 '완공되는' 대상 → will have been p.p.", fx: "gear" },
  { p: "G", lv: 3, s: "The old school building is said ____ during the war.", o: ["to have been destroyed", "to be destroyed", "to have destroyed", "destroying"], k: "during the war", e: "is said(현재)보다 앞선 과거(전쟁 중) + 건물은 '파괴되는' 대상 → to have been p.p.", fx: "gear" },
  { p: "G", lv: 3, s: "The secret files ____ before the inspectors arrived the next morning.", o: ["had been destroyed", "had destroyed", "have been destroyed", "were destroying"], k: "before the inspectors arrived", e: "도착(과거)보다 먼저 + 서류는 '파기되는' 대상 → 과거완료 수동 had been p.p.", fx: "gear" },
  { p: "G", lv: 3, s: "Since 2010, more than a million trees ____ along the city's rivers.", o: ["have been planted", "have planted", "were planted", "had been planted"], k: "Since 2010", e: "since + 과거 → 현재완료, 나무는 '심어지는' 대상 → have been p.p.", fx: "gear" },
];

// 🔔 보스 시계 — 빈칸 두 개
export const TENSE_BOSS = [
  { p: "X", lv: 4, s: "If she ____ the bus this morning, she ____ late for the exam now.", o: ["had caught / wouldn't be", "caught / wouldn't have been", "had caught / wouldn't have been", "catches / won't be"], k: "now", e: "혼합가정법: 과거(this morning) 가정 had p.p. + 현재(now) 결과 would + 원형.", fx: "mirror" },
  { p: "X", lv: 4, s: "By the time the ambulance ____, the man ____ consciousness.", o: ["arrived / had lost", "had arrived / lost", "arrives / has lost", "arrived / has lost"], k: "By the time", e: "도착(과거)보다 의식을 잃은 게 먼저 → arrived / had lost.", fx: "back2" },
  { p: "X", lv: 4, s: "If I ____ about the quiz, I ____ last night.", o: ["had known / would have studied", "knew / would study", "had known / would study", "know / will study"], k: "last night", e: "어젯밤(과거) 사실 반대 → had p.p. / would have p.p.", fx: "mirror" },
  { p: "X", lv: 4, s: "The museum ____ in 1900 and ____ three times since then.", o: ["was built / has been repaired", "built / has repaired", "was built / was repaired", "has been built / had been repaired"], k: "since then", e: "1900년(과거) → was built, since then → 현재완료 수동.", fx: "gear" },
  { p: "X", lv: 4, s: "We'll go hiking if it ____ sunny tomorrow, but I wonder if it ____.", o: ["is / will be", "will be / is", "is / is", "will be / will be"], k: "wonder if", e: "조건 부사절 if → 현재(is), 명사절 if(~인지) → will be.", fx: "now" },
  { p: "X", lv: 4, s: "He ____ his key. Otherwise, he ____ inside the house right now.", o: ["must have lost / would be", "should have lost / will be", "must lose / would have been", "can't have lost / would be"], k: "right now", e: "과거 추측 must have p.p. + Otherwise 현재 가정 would + 원형.", fx: "ques" },
  { p: "X", lv: 4, s: "When I ____ home last night, my sister ____ dinner already.", o: ["got / had made", "had got / made", "get / has made", "got / has made"], k: "already", e: "귀가(과거)보다 먼저 이미 → got / had made.", fx: "back2" },
  { p: "X", lv: 4, s: "The road ____ since last month, so we ____ a detour every day these days.", o: ["has been closed / take", "was closed / took", "has closed / take", "had been closed / will take"], k: "since last month", e: "since + 과거 → 현재완료 수동 has been closed, 요즘의 습관 → 현재 take.", fx: "gear" },
  { p: "X", lv: 4, s: "You ____ me you were coming! I ____ a bigger cake if I had known.", o: ["should have told / would have baked", "must have told / would bake", "should tell / will bake", "can't have told / would have baked"], k: "if I had known", e: "말해 줬어야지(후회) should have p.p. + 가정법 과거완료 would have p.p.", fx: "ques" },
  { p: "X", lv: 4, s: "It is the first time I ____ abroad, and I ____ about it since last month.", o: ["have traveled / have been excited", "traveled / was excited", "had traveled / am excited", "travel / had been excited"], k: "It is the first time", e: "It is the first time + 현재완료, since last month → 현재완료.", fx: "perf" },
  { p: "X", lv: 4, s: "Once the results ____, you ____ an email with your score.", o: ["are announced / will receive", "will be announced / receive", "are announcing / will receive", "announced / would receive"], k: "Once", e: "시간 부사절(once)은 현재 수동 are announced, 주절은 미래 will receive.", fx: "now" },
  { p: "X", lv: 4, s: "As soon as she ____ the news, she realized she ____ a terrible mistake.", o: ["heard / had made", "had heard / made", "hears / has made", "heard / has made"], k: "realized", e: "들은 것·깨달은 것(과거)보다 실수가 먼저 → heard / had made.", fx: "back2" },
];
