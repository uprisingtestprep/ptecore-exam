const ACCESS_CODE = "PTECORE9000";
const OPEN_TASKS = new Set(["read_aloud","repeat_sentence","describe_image","respond_to_situation","answer_short_question","summarize_written_text","write_email","summarize_spoken_text"]);
const TEXT_TASKS = new Set(["summarize_written_text","write_email","summarize_spoken_text","write_from_dictation"]);
const SINGLE_TASKS = new Set(["reading_mc_single_answer","listening_mc_single_answer","select_missing_word"]);
const MULTI_TASKS = new Set(["reading_mc_multiple_answers","listening_mc_multiple_answers"]);
const LABELS = {
 read_aloud:"Read Aloud",repeat_sentence:"Repeat Sentence",describe_image:"Describe Image",
 respond_to_situation:"Respond to a Situation",answer_short_question:"Answer Short Question",
 summarize_written_text:"Summarize Written Text",write_email:"Write Email",
 reading_writing_fill_blanks:"Reading and Writing Fill in the Blanks",
 reading_mc_multiple_answers:"Reading Multiple Choice, Multiple Answers",
 reorder_paragraph:"Reorder Paragraph",reading_fill_blanks:"Reading Fill in the Blanks",
 reading_mc_single_answer:"Reading Multiple Choice, Single Answer",
 summarize_spoken_text:"Summarize Spoken Text",
 listening_mc_multiple_answers:"Listening Multiple Choice, Multiple Answers",
 listening_fill_blanks:"Listening Fill in the Blanks",
 listening_mc_single_answer:"Listening Multiple Choice, Single Answer",
 select_missing_word:"Select Missing Word",highlight_incorrect_words:"Highlight Incorrect Words",
 write_from_dictation:"Write from Dictation"
};

let allQuestions=[]; let pool=[]; let index=0; let answers={}; let recordings={};
let questionTimer=null; let timeLeft=0; let recorder=null; let recordingChunks=[];
const $=id=>document.getElementById(id);
const esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));

window.addEventListener("DOMContentLoaded",()=>{
  $("unlock").addEventListener("click",unlock); $("code").addEventListener("keydown",e=>{if(e.key==="Enter")unlock()});
  $("prev").addEventListener("click",()=>move(-1)); $("next").addEventListener("click",()=>move(1));
  $("clear").addEventListener("click",clearAnswer); $("finish").addEventListener("click",renderReview);
  $("return").addEventListener("click",()=>show("sim")); $("task-filter").addEventListener("change",applyFilter);
  $("jump").addEventListener("change",e=>{index=Number(e.target.value);render()});
});

async function unlock(){
  if($("code").value.trim().toUpperCase()!==ACCESS_CODE){$("gate-error").textContent="That access code is not correct.";return}
  try{const r=await fetch("questions.json");if(!r.ok)throw new Error(r.status);allQuestions=await r.json()}
  catch(e){$("gate-error").textContent="Questions could not load. Start a local web server in the simulator folder, then open its local address.";return}
  const filter=$("task-filter"); filter.innerHTML='<option value="all">All 1,000 questions</option>'+Object.keys(LABELS).map(t=>`<option value="${t}">${esc(LABELS[t])}</option>`).join("");
  pool=[...allQuestions]; index=0; buildJump(); show("sim"); render();
}

function show(id){["gate","sim","review"].forEach(x=>$(x).classList.toggle("hidden",x!==id))}
function applyFilter(){const t=$("task-filter").value;pool=t==="all"?[...allQuestions]:allQuestions.filter(q=>q.task_type===t);index=0;buildJump();render()}
function buildJump(){$("jump").innerHTML=pool.map((q,i)=>`<option value="${i}">${i+1}. ${LABELS[q.task_type]} #${q.id}</option>`).join("")}
function move(delta){index=Math.max(0,Math.min(pool.length-1,index+delta));render()}
function clearAnswer(){delete answers[pool[index].id];delete recordings[pool[index].id];render()}

function render(){
  stopTimer(); stopRecorder(true); speechSynthesis.cancel(); const q=pool[index]; if(!q)return;
  $("jump").value=String(index); $("task-name").textContent=LABELS[q.task_type];
  $("counter").textContent=`Question ${index+1} of ${pool.length} | Bank ID ${q.id}`;
  $("instructions").textContent=q.instructions||LABELS[q.task_type];
  $("meta").innerHTML=`<strong>Section:</strong> ${esc(q.section)}<br><strong>Difficulty:</strong> ${esc(q.difficulty)}<br><strong>Topic:</strong> ${esc(q.topic)}`;
  $("progress-bar").style.width=`${(index+1)/pool.length*100}%`;
  $("prev").disabled=index===0; $("next").textContent=index===pool.length-1?"Save response":"Save and next";
  renderMedia(q); renderPrompt(q); renderResponse(q); startTimer(Number(q.response_seconds||q.preparation_seconds||120));
}

function renderMedia(q){
  const wrap=$("media");wrap.innerHTML="";
  if(q.image_path){const img=document.createElement("img");img.className="image-prompt";img.src=q.image_path;img.alt=q.image_brief||"PTE Core image prompt";img.onerror=()=>{img.replaceWith(messageBox("Image asset is not available yet. Image brief: "+(q.image_brief||"No brief supplied.")))};wrap.appendChild(img)}
  if(q.audio_path){
    const box=document.createElement("div");box.className="audio-box";
    box.innerHTML=`<strong>Audio prompt</strong><p class="audio-status">Uses ${esc(q.audio_path.split('/').pop())}. Browser speech is a local fallback when the media file is absent.</p>`;
    const btn=document.createElement("button");btn.textContent="Play audio";btn.addEventListener("click",()=>playAudio(q,btn));box.appendChild(btn);wrap.appendChild(box)
  }
}

function playAudio(q,btn){
  btn.disabled=true;btn.textContent="Playing";const audio=new Audio(q.audio_path);
  const reset=()=>{btn.disabled=false;btn.textContent="Play audio"};audio.addEventListener("ended",reset,{once:true});
  audio.addEventListener("error",()=>{const text=q.task_type==="select_missing_word"?(q.clipped_audio_script||q.audio_script):(q.audio_script||q.prompt_text);if(text){const u=new SpeechSynthesisUtterance(String(text).replace("[BEEP]"," beep "));u.lang="en-CA";u.onend=reset;speechSynthesis.speak(u)}else reset()},{once:true});
  audio.play().catch(()=>audio.dispatchEvent(new Event("error")));
}

function renderPrompt(q){
  const p=$("prompt");p.innerHTML="";
  if(q.passage)p.appendChild(messageBox(q.passage,"passage"));
  if(q.question)p.appendChild(messageBox(q.question,"prompt-box"));
  if(q.prompt_text && !["listening_fill_blanks","highlight_incorrect_words"].includes(q.task_type))p.appendChild(messageBox(q.prompt_text,"prompt-box"));
}
function messageBox(text,cls="prompt-box"){const d=document.createElement("div");d.className=cls;d.textContent=text;return d}

function renderResponse(q){
  const r=$("response");r.innerHTML="";
  if(SINGLE_TASKS.has(q.task_type))return renderChoices(q,false);
  if(MULTI_TASKS.has(q.task_type))return renderChoices(q,true);
  if(q.task_type==="reading_writing_fill_blanks")return renderDropdownBlanks(q,false);
  if(q.task_type==="reading_fill_blanks")return renderDropdownBlanks(q,true);
  if(q.task_type==="listening_fill_blanks")return renderListeningBlank(q);
  if(q.task_type==="reorder_paragraph")return renderReorder(q);
  if(q.task_type==="highlight_incorrect_words")return renderHighlight(q);
  if(TEXT_TASKS.has(q.task_type))return renderText(q);
  return renderRecording(q);
}

function optionEntries(options){return Array.isArray(options)?options.map((v,i)=>[i,v]):Object.entries(options)}
function renderChoices(q,multi){
  const saved=answers[q.id]??(multi?[]:null); const r=$("response");
  optionEntries(q.options).forEach(([key,text])=>{const lab=document.createElement("label");lab.className="option";const input=document.createElement("input");input.type=multi?"checkbox":"radio";input.name="choice";input.checked=multi?saved.map(String).includes(String(key)):String(saved)===String(key);
    input.addEventListener("change",()=>{if(multi){let a=answers[q.id]||[];a=input.checked?[...a,key]:a.filter(x=>String(x)!==String(key));answers[q.id]=a}else answers[q.id]=key});lab.append(input,document.createTextNode(text));r.appendChild(lab)});
}

function renderDropdownBlanks(q,shared){
  const saved=answers[q.id]||{};const box=document.createElement("div");box.className="passage";
  const parts=q.passage.split(/(\[\d+\])/);parts.forEach(part=>{const m=part.match(/^\[(\d+)\]$/);if(!m){box.appendChild(document.createTextNode(part));return}const n=Number(m[1]);const spec=q.blanks.find(b=>Number(b.blank)===n);const sel=document.createElement("select");sel.className="blank-select";const opts=shared?q.options:spec.options;sel.innerHTML='<option value="">Choose</option>'+opts.map(x=>`<option value="${esc(x)}">${esc(x)}</option>`).join("");sel.value=saved[n]||"";sel.addEventListener("change",()=>{answers[q.id]={...(answers[q.id]||{}),[n]:sel.value}});box.appendChild(sel)});$("prompt").innerHTML="";$("prompt").appendChild(box);
}

function renderListeningBlank(q){
  const saved=answers[q.id]||{};const box=document.createElement("div");box.className="passage";let cursor=0;const text=q.prompt_text;
  text.split("_____").forEach((part,i,arr)=>{box.appendChild(document.createTextNode(part));if(i<arr.length-1){const input=document.createElement("input");input.style.width="160px";input.value=saved[i+1]||"";input.setAttribute("aria-label",`Blank ${i+1}`);input.addEventListener("input",()=>{answers[q.id]={...(answers[q.id]||{}),[i+1]:input.value.trim()}});box.appendChild(input)}});$("response").appendChild(box)
}

function renderReorder(q){
  let order=answers[q.id]||q.units.map(u=>u.label);answers[q.id]=order;const r=$("response");
  const draw=()=>{r.innerHTML="";order.forEach((label,i)=>{const unit=q.units.find(u=>u.label===label);const row=document.createElement("div");row.className="reorder-row";row.innerHTML=`<div><strong>${i+1}.</strong> ${esc(unit.text)}</div>`;const moves=document.createElement("div");moves.className="moves";[["Up",-1],["Down",1]].forEach(([name,d])=>{const b=document.createElement("button");b.textContent=name;b.disabled=(i===0&&d<0)||(i===order.length-1&&d>0);b.onclick=()=>{const j=i+d;[order[i],order[j]]=[order[j],order[i]];answers[q.id]=[...order];draw()};moves.appendChild(b)});row.appendChild(moves);r.appendChild(row)})};draw()
}

function renderHighlight(q){
  const selected=new Set(answers[q.id]||[]);const r=$("response");const box=document.createElement("div");box.className="passage";
  q.prompt_text.split(/(\s+)/).forEach((token,i)=>{if(/^\s+$/.test(token)){box.appendChild(document.createTextNode(token));return}const span=document.createElement("span");span.className="word"+(selected.has(i)?" selected":"");span.textContent=token;span.onclick=()=>{selected.has(i)?selected.delete(i):selected.add(i);answers[q.id]=[...selected];span.classList.toggle("selected")};box.appendChild(span)});r.appendChild(box)
}

function renderText(q){
  const ta=document.createElement("textarea");ta.className="answer-text";ta.placeholder="Type your response here";ta.value=answers[q.id]||"";
  const count=document.createElement("div");count.className="word-count";const update=()=>{answers[q.id]=ta.value;const n=ta.value.trim()?ta.value.trim().split(/\s+/).length:0;count.textContent=`${n} words`+(q.word_limits?` | Target ${q.word_limits.minimum}-${q.word_limits.maximum}`:"")};ta.addEventListener("input",update);$("response").append(ta,count);update()
}

function renderRecording(q){
  const box=document.createElement("div");box.className="record-box";box.innerHTML="<strong>Microphone practice</strong><p>Your recording stays in this browser tab and is not automatically scored.</p>";
  const btn=document.createElement("button");btn.textContent="Start recording";const status=document.createElement("span");status.style.marginLeft="12px";
  btn.onclick=async()=>{if(recorder&&recorder.state==="recording"){stopRecorder(false);btn.textContent="Start recording";status.textContent="Recording saved for this review.";status.className="";return}try{const stream=await navigator.mediaDevices.getUserMedia({audio:true});recordingChunks=[];recorder=new MediaRecorder(stream);recorder.ondataavailable=e=>recordingChunks.push(e.data);recorder.onstop=()=>{const blob=new Blob(recordingChunks,{type:recorder.mimeType});recordings[q.id]=URL.createObjectURL(blob);answers[q.id]="Recorded response";stream.getTracks().forEach(t=>t.stop())};recorder.start();btn.textContent="Stop recording";status.textContent=" Recording";status.className="recording"}catch(e){status.textContent=" Microphone permission was not available. You can still rehearse aloud."}};
  box.append(btn,status);if(recordings[q.id]){const a=document.createElement("audio");a.controls=true;a.src=recordings[q.id];a.style.width="100%";a.style.marginTop="12px";box.appendChild(a)}$("response").appendChild(box)
}

function stopRecorder(discard){if(recorder&&recorder.state==="recording"){if(discard)recorder.onstop=null;recorder.stop()}recorder=null}
function startTimer(seconds){timeLeft=seconds;updateTimer();questionTimer=setInterval(()=>{timeLeft=Math.max(0,timeLeft-1);updateTimer();if(timeLeft===0)stopTimer()},1000)}
function stopTimer(){clearInterval(questionTimer);questionTimer=null}
function updateTimer(){const m=String(Math.floor(timeLeft/60)).padStart(2,"0"),s=String(timeLeft%60).padStart(2,"0");$("timer").textContent=`${m}:${s}`}

function normalize(x){return String(x??"").trim().toLowerCase().replace(/[.,!?;:]/g,"").replace(/\s+/g," ")}
function sameSet(a,b){return a.length===b.length&&a.map(String).sort().join("|")===b.map(String).sort().join("|")}
function objectiveResult(q,user){
  if(OPEN_TASKS.has(q.task_type))return null;
  if(SINGLE_TASKS.has(q.task_type))return String(user)===String(q.correct_answer??q.answer.correct_answer);
  if(MULTI_TASKS.has(q.task_type))return sameSet(user||[],q.correct_answers||q.answer.correct_answers);
  if(q.task_type==="reorder_paragraph")return sameSet([],[])&&JSON.stringify(user||[])===JSON.stringify(q.correct_order);
  if(q.task_type.includes("fill_blanks")){
    const expected=q.task_type==="listening_fill_blanks"?Object.fromEntries(q.blanks.map((b,i)=>[i+1,b.answer])):q.answer.blank_answers;
    return Object.entries(expected).every(([k,v])=>normalize((user||{})[k])===normalize(v));
  }
  if(q.task_type==="highlight_incorrect_words"){
    const tokens=q.prompt_text.split(/(\s+)/);const picked=(user||[]).map(i=>normalize(tokens[i]));return sameSet(picked,q.incorrect_words.map(normalize));
  }
  if(q.task_type==="write_from_dictation")return normalize(user)===normalize(q.answer.transcript);
  return null;
}

function answerDisplay(q){
  if(q.correct_order)return q.correct_order.join(" -> ");
  if(q.correct_answers)return q.correct_answers.join(", ");
  if(q.correct_answer!==undefined)return String(q.correct_answer);
  if(q.answer?.model_response)return q.answer.model_response;
  if(q.answer?.transcript)return q.answer.transcript;
  return JSON.stringify(q.answer,null,2)
}
function userDisplay(v){if(v===undefined)return "No response";if(Array.isArray(v))return v.join(", ");if(typeof v==="object")return JSON.stringify(v,null,2);return String(v)}

function renderReview(){
  stopTimer();stopRecorder(true);speechSynthesis.cancel();show("review");let correct=0,objective=0,self=0;const wrap=$("review-list");wrap.innerHTML="";
  allQuestions.forEach(q=>{if(answers[q.id]===undefined)return;const result=objectiveResult(q,answers[q.id]);if(result===null)self++;else{objective++;if(result)correct++}
    const item=document.createElement("section");item.className="review-item "+(result===null?"self":result?"correct":"incorrect");item.innerHTML=`<h3>#${q.id} ${esc(LABELS[q.task_type])}</h3><div class="review-grid"><div class="review-box"><strong>Your response</strong>${esc(userDisplay(answers[q.id]))}</div><div class="review-box"><strong>Answer or model</strong>${esc(answerDisplay(q))}</div></div><p><strong>Why:</strong> ${esc(q.rationale||"Review the answer against the task instructions.")}</p>${q.audio_script?`<details><summary>Audio transcript for review</summary><p>${esc(q.audio_script)}</p></details>`:""}`;wrap.appendChild(item)});
  $("summary").innerHTML=`<strong>Practice review</strong><p>${correct} of ${objective} completed objective items matched the stored answers. ${self} completed open-response items are marked for self-review.</p>`;
}
