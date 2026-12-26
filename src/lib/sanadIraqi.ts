import {clean} from './sanadCommands.ts'
export function understood(raw:string){
 return clean(raw).replace(/^(?:(?:هلو|السلام عليكم|عيني|ممكن|حباب|يمعود|فدوه|رجاء|اذا ممكن|يا سند|سند|بعد اذنك|عاشت ايدك|تكدر|بلا زحمه) )+/,'')
 .replace(/ (?:حباب|يمعود|بلا زحمه|اذا ممكن|فدوه|رجاء|عاشت ايدك)$/,'')
 .replace(/^(?:شلون اكدر|شون اكدر|شون اگدر|شلون اگدر|اشلون|شلون ممكن|شون) /,'شلون ')
 .replace(/^وين (?:الگي|الگيه|الكاه|الكا|الگه|احصل|الگيلي|الگى|الكه|الكي|القي|القا) /,'وين الكه ')
 .replace(/^((?:دزني|وصلني|وديني|اخذني|روح بيه|نقلني|خليني اروح|اريد اروح|وديلي) (?:علي |الي |ل |ع |للقسم )?)/,'وديني ')
 .replace(/^(?:عندي سوال عن|محتاج شرح عن|فهمني|فهمني شنو|اريد اعرف شنو|شنو يعني|شنو معني|شنو سالفه|اشرحلي|اشرح لي) /,'اشرح ')
 .replace(/^(?:شوكت امتحاني|شوكت الامتحان الجاي|يمته امتحاني|اقرب امتحان الي)$/,'اقرب امتحان')
 .replace(/باجر|باكر|باچر/g,'باچر').replace(/الرياضايات|الرياضياتت/g,'الرياضيات')
}
const facts=[
 [/نيوتن الاول|قانون القصور|newton s first|newton first/,'قانون نيوتن الأول','Newton’s first law','ΣF = 0 → a = 0','الجسم يبقى ساكن أو يتحرك بسرعة ثابتة بخط مستقيم إذا محصلة القوى صفر.','Zero net force means constant velocity.'],
 [/نيوتن الثاني|قانون الحركه الثاني|newton s second|newton second/,'قانون نيوتن الثاني','Newton’s second law','ΣF = ma','كتلة ٣ كغم بتعجيل ٢ م/ث² تحتاج محصلة ٦ نيوتن.','3 kg × 2 m/s² = 6 N.'],
 [/نيوتن الثالث|الفعل ورد الفعل|newton s third|newton third/,'قانون نيوتن الثالث','Newton’s third law','F₁₂ = −F₂₁','القوتين متساويتين بالمقدار ومتعاكستين بالاتجاه وتأثر كل وحدة على جسم مختلف.','The forces act on different objects.'],
 [/الاجهاد (?:العادي|المحوري)|قانون الاجهاد|normal stress/,'الإجهاد المحوري المتوسط','Average axial stress','σ = F/A','١٠٠ نيوتن على ٢٠ ملم² تساوي ٥ ميغاباسكال.','100 N over 20 mm² gives 5 MPa.'],
 [/قانون الانفعال|الانفعال الطولي|axial strain/,'الانفعال الطولي','Axial strain','ε = ΔL/L₀','قسّم التغيّر بالطول على الطول الأصلي بنفس الوحدات.','Divide the length change by original length.'],
 [/معامل يون[كغگ]|young s modulus|young modulus/,'معامل يونغ','Young’s modulus','E = σ/ε','ضمن المنطقة المرنة الخطية، الإجهاد على الانفعال.','Stress divided by strain in the linear elastic range.'],
 [/قانون الكثافه|احسب الكثافه|density formula/,'الكثافة','Density','ρ = m/V','الكتلة على الحجم. ٦ كغم على ٢ م³ تساوي ٣ كغم/م³.','Mass divided by volume.'],
 [/الضغط (?:الميكانيكي|العادي)|قانون الضغط$|pressure formula/,'الضغط المتوسط','Average pressure','P = F⊥/A','القوة العمودية على المساحة. وحدة الضغط باسكال.','Normal force per unit area, in pascals.'],
 [/قانون كيرشوف (?:الاول|للتيار)|كيرشوف للتيارات|^kcl$/,'كيرشوف للتيار','Kirchhoff current law','ΣI = 0','مجموع التيارات الداخلة للعقدة يساوي مجموع الخارجة.','Current entering a node equals current leaving.'],
 [/قانون كيرشوف (?:الثاني|للجهد)|كيرشوف للفولتيه|^kvl$/,'كيرشوف للجهد','Kirchhoff voltage law','ΣV = 0','اجمع فروق الجهد بإشاراتها حول حلقة مغلقة بدائرة اعتيادية.','Sum signed voltages around a closed lumped circuit loop.'],
 [/قانون الطاقه الحركيه|kinetic energy/,'الطاقة الحركية الانتقالية','Translational kinetic energy','K = ½mv²','نصف الكتلة في مربع السرعة بالحركة الكلاسيكية.','Classical motion at speed v.'],
 [/قانون التردد$|احسب التردد|frequency formula/,'التردد','Frequency','f = 1/T','إذا الدورة تستغرق ٠٫٠٢ ثانية فالتردد ٥٠ هرتز.','A period of 0.02 s gives 50 Hz.']
] as const
export function extraAnswer(q:string,ar:boolean){
 if(/^(?:وين الكه |اشرح |شنو |ما هو |اريد )?(?:قانون |قوانين )?نيوتن$/.test(q))return {text:ar?'تقصد يا قانون من قوانين الحركة؟':'Which law of motion?',choices:ar?['نيوتن الأول','نيوتن الثاني','نيوتن الثالث']:['Newton first','Newton second','Newton third']}
 if(/كيرشوف$|kirchhoff$/.test(q))return {text:ar?'تقصد التيار لو الجهد؟':'Current or voltage?',choices:ar?['كيرشوف للتيارات','كيرشوف للفولتية']:['KCL','KVL']}
 if(/(?:فرق|قارن|مقارنه|الفرق|vs |difference)/.test(q)&&/اجهاد/.test(q)&&/انفعال/.test(q))return {text:'الإجهاد قوة على مساحة ووحدته باسكال، والانفعال تغيّر الطول نسبةً للطول الأصلي وما عنده وحدة. مثال، شدّ السلك يولّد إجهاد واستطالته النسبية هي الانفعال.'}
 if(!/فرق بين|الفرق|مقارنه|سبب|لماذا|ليش|اثبت|برهن|اشتق|استنتج|derive|why/.test(q)){
 const fact=facts.find(([re])=>re.test(q))
 if(fact)return {text:(ar?fact[1]:fact[2])+' · ⁦'+fact[3]+'⁩ · '+(ar?fact[4]:fact[5])}
 }
 if(/شلون|وين|اشرح|اريد|كيف|how|where/.test(q)){
 if(/اختصاراتي|اخر خمس|اخر 5|تخصيص الاختصارات|shortcuts|الخصوصيه/.test(q))return {text:ar?'من المحاضرات والمواد افتح «اختصاراتي والخصوصية». فعّل التخصيص، واضغط النجمة يم الاختصار. آخر خمسة ملفات تظهر بنفس المكان.':'Open Shortcuts & privacy under Lectures, enable personalization and star a shortcut.',target:'courses' as const}
 if(/مقعدي|مكاني بالامتحان|رقم مقعد|مقعد الامتحان|my seat/.test(q))return {text:ar?'افتح الجدول والقاعات، اختار القاعات وأدخل رمز الاستعلام اللي استلمته من المسؤول. لا تكتب الرمز بالمحادثة.':'Open Timetable and rooms → Rooms. Enter your lookup code there, not in chat.',target:'planning' as const}
 if(/اثبت البرنامج|اثبت التطبيق|انصب البرنامج|انصب التطبيق|انزله عالايفون|install app/.test(q))return {text:ar?'من القائمة الجانبية اختار «تثبيت التطبيق». بالآيفون افتح الموقع بسفاري واضغط مشاركة ثم إضافة إلى الشاشة الرئيسية.':'Choose Install app in the sidebar. On iPhone use Safari → Share → Add to Home Screen.'}
 if(/احول.*(?:صباحي|مسائي)|اغير.*(?:دراسه|وجبه)|ابدل.*وجبه/.test(q))return {text:ar?'احفظ شغلك، افتح القائمة الجانبية واختار «تبديل الدراسة»، بعدها اختار صباحي أو مسائي.':'Save your work, then select Switch period in the sidebar.'}
 if(/اطفي الصوت|اكتم الصوت|اسكت الصوت|اشغل الصوت|mute sound/.test(q))return {text:ar?'اضغط النوتة الموسيقية بالشريط الرئيسي لكتم أو تشغيل نغمات الواجهة وصوت الدليل.':'Use the music note in the top bar for interface and guide sound.'}
 if(/ارجع.*(?:وقفت|وصلت)|اكمل.*محاضره|resume reading/.test(q))return {text:ar?'افتح المحاضرات والمواد. إذا عندك تقدّم محفوظ اضغط «كمّل من وين وقفت».':'Open Lectures and choose Continue reading when available.',target:'courses' as const}
 }
 return undefined
}