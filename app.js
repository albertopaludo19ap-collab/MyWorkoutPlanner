const SUPABASE_URL = "https://fbuvknnpcqzusddjukgx.supabase.co";
const SUPABASE_ANON_KEY = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImZidXZrbm5wY3F6dXNkZGp1a2d4Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTU4MTM4NzMsImV4cCI6MjExMTM4OTg3M30.S7Af5FCLLg_rE4Mu_X5KYyEAmAEZuq0OQC3z803lNHM";
const FOOD_APP_URL = "https://myfoodplanner.vercel.app";
const LOGO_TORO_URL = "./IMG_2986.jpeg";

const supabaseClient = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

const state = {
  user: null,
  exercises: [],
  days: [],
  planItems: [],
  logs: [],
  selectedDayId: null,
  activeTab: "dashboard",
  timerRemaining: 90,
  timerInterval: null
};

const el = (id) => document.getElementById(id);

function syncLogoAssets() {
  if (el("authLogoImg")) el("authLogoImg").src = LOGO_TORO_URL;
  if (el("headerLogoImg")) el("headerLogoImg").src = LOGO_TORO_URL;
  if (el("favicon-link")) el("favicon-link").href = LOGO_TORO_URL;
  if (el("apple-icon-link")) el("apple-icon-link").href = LOGO_TORO_URL;
}

function escapeHtml(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function todayISO() {
  const now = new Date();
  const offset = now.getTimezoneOffset();
  const local = new Date(now.getTime() - offset * 60000);
  return local.toISOString().slice(0, 10);
}

function formatDateIT(isoStr) {
  if (!isoStr) return "";
  const parts = String(isoStr).slice(0, 10).split("-");
  if (parts.length !== 3) return isoStr;
  return `${parts[2]}/${parts[1]}/${parts[0]}`;
}

function formatSecondsMMSS(totalSec) {
  const safe = Math.max(0, parseInt(totalSec, 10) || 0);
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

function getUnilateralLabel(muscleGroup, isUnilateral) {
  if (!isUnilateral) return "";
  if (muscleGroup === "Gambe") return "Mono gamba";
  if (["Bicipiti", "Tricipiti", "Deltoidi", "Petto", "Dorso"].includes(muscleGroup)) {
    return "Mono braccio";
  }
  return "Mono-arto";
}

function formatRepRange(minReps, maxReps, fallbackText = "") {
  const minVal = parseInt(minReps, 10);
  const maxVal = parseInt(maxReps, 10);
  if (!Number.isNaN(minVal) && !Number.isNaN(maxVal)) {
    return `Min ${minVal} - Max ${maxVal} reps`;
  }
  if (!Number.isNaN(minVal)) return `Min ${minVal} reps`;
  if (!Number.isNaN(maxVal)) return `Max ${maxVal} reps`;
  return fallbackText ? `${fallbackText} reps` : "";
}

function initLinks() {
  const foodLinks = [el("foodAppLink"), el("dashboardFoodBtn")].filter(Boolean);
  foodLinks.forEach((link) => {
    link.href = FOOD_APP_URL;
  });
}

function setActiveTab(tabName) {
  state.activeTab = tabName;
  document.querySelectorAll(".tab-btn").forEach((btn) => {
    btn.classList.toggle("active", btn.dataset.tab === tabName);
  });
  document.querySelectorAll(".tab-panel").forEach((panel) => {
    panel.classList.toggle("hidden", panel.id !== `tab-${tabName}`);
  });
  if (tabName === "log") {
    syncLogWithSelectedExercise(false);
  }
}

function renderTimerDisplay() {
  if (el("restTimerDisplay")) {
    el("restTimerDisplay").textContent = formatSecondsMMSS(state.timerRemaining);
  }
}

function startTimer(customSeconds = null) {
  if (typeof customSeconds === "number" && customSeconds > 0) {
    state.timerRemaining = customSeconds;
    if (el("restDurationInput")) el("restDurationInput").value = String(customSeconds);
  } else if (state.timerRemaining <= 0) {
    const inputSec = parseInt(el("restDurationInput")?.value, 10) || 90;
    state.timerRemaining = inputSec;
  }

  if (state.timerInterval) {
    clearInterval(state.timerInterval);
  }
  renderTimerDisplay();

  state.timerInterval = setInterval(() => {
    if (state.timerRemaining > 1) {
      state.timerRemaining -= 1;
      renderTimerDisplay();
    } else {
      state.timerRemaining = 0;
      renderTimerDisplay();
      clearInterval(state.timerInterval);
      state.timerInterval = null;
      if (el("logStatus")) {
        el("logStatus").textContent = "Recupero completato! Pronta la prossima serie.";
      }
    }
  }, 1000);
}

function pauseTimer() {
  if (state.timerInterval) {
    clearInterval(state.timerInterval);
    state.timerInterval = null;
  }
}

function resetTimer() {
  pauseTimer();
  const inputSec = parseInt(el("restDurationInput")?.value, 10) || 90;
  state.timerRemaining = inputSec;
  renderTimerDisplay();
}

async function handleAuthSession(session) {
  syncLogoAssets();
  state.user = session?.user ?? null;

  if (!state.user) {
    el("authWrapper").classList.remove("hidden");
    el("appSection").classList.add("hidden");
    el("logoutBtn").classList.add("hidden");
    el("userEmailLabel").textContent = "Gestione allenamenti, scheda e carichi";
    return;
  }

  el("authWrapper").classList.add("hidden");
  el("appSection").classList.remove("hidden");
  el("logoutBtn").classList.remove("hidden");
  el("userEmailLabel").textContent = state.user.email || "Utente connesso";
  el("authMessage").textContent = "";

  if (!el("logDateInput").value) {
    el("logDateInput").value = todayISO();
  }

  await loadAllData();
}

async function signIn() {
  el("authMessage").textContent = "";
  const email = el("emailInput").value.trim();
  const password = el("passwordInput").value;
  if (!email || !password) {
    el("authMessage").textContent = "Inserisci email e password.";
    return;
  }

  const { error } = await supabaseClient.auth.signInWithPassword({ email, password });
  if (error) {
    el("authMessage").textContent = error.message;
  }
}

async function signUp() {
  el("authMessage").textContent = "";
  const email = el("emailInput").value.trim();
  const password = el("passwordInput").value;
  if (!email || !password) {
    el("authMessage").textContent = "Inserisci email e password per registrarti.";
    return;
  }

  const { error } = await supabaseClient.auth.signUp({ email, password });
  if (error) {
    el("authMessage").textContent = error.message;
  } else {
    el("authMessage").style.color = "#facc15";
    el("authMessage").textContent = "Registrazione inviata. Controlla l'email se è richiesta la conferma.";
  }
}

async function signOut() {
  pauseTimer();
  await supabaseClient.auth.signOut();
}

async function loadAllData() {
  if (!state.user) return;
  const uid = state.user.id;

  const [exRes, daysRes, itemsRes, logsRes] = await Promise.all([
    supabaseClient.from("workout_exercises").select("*").eq("user_id", uid).order("name", { ascending: true }),
    supabaseClient.from("workout_days").select("*").eq("user_id", uid).order("created_at", { ascending: true }),
    supabaseClient.from("workout_plan_items").select("*").eq("user_id", uid).order("sort_order", { ascending: true }),
    supabaseClient.from("workout_logs").select("*").eq("user_id", uid).order("log_date", { ascending: false }).order("created_at", { ascending: false })
  ]);

  if (exRes.error) console.error("Errore esercizi:", exRes.error);
  if (daysRes.error) console.error("Errore giorni:", daysRes.error);
  if (itemsRes.error) console.error("Errore item scheda:", itemsRes.error);
  if (logsRes.error) console.error("Errore log:", logsRes.error);

  state.exercises = exRes.data || [];
  state.days = daysRes.data || [];
  state.planItems = itemsRes.data || [];
  state.logs = logsRes.data || [];

  if (!state.selectedDayId && state.days.length > 0) {
    state.selectedDayId = state.days[0].id;
  } else if (state.selectedDayId && !state.days.some((d) => d.id === state.selectedDayId)) {
    state.selectedDayId = state.days[0]?.id || null;
  }

  renderAll();
}

function getExerciseById(id) {
  return state.exercises.find((e) => e.id === id) || null;
}

function updateUnilateralLabels() {
  const exGroup = el("exGroupInput")?.value || "";
  if (el("exUnilateralLabel")) {
    if (exGroup === "Gambe") {
      el("exUnilateralLabel").textContent = "Mono-arto — Mono gamba";
    } else if (["Bicipiti", "Tricipiti", "Deltoidi", "Petto", "Dorso"].includes(exGroup)) {
      el("exUnilateralLabel").textContent = "Mono-arto — Mono braccio";
    } else {
      el("exUnilateralLabel").textContent = "Mono-arto (mono braccio / mono gamba)";
    }
  }

  const selectedEx = getExerciseById(el("logExerciseSelect")?.value);
  if (el("logUnilateralLabel")) {
    const group = selectedEx?.muscle_group || "";
    if (group === "Gambe") {
      el("logUnilateralLabel").textContent = "Mono gamba";
    } else if (["Bicipiti", "Tricipiti", "Deltoidi", "Petto", "Dorso"].includes(group)) {
      el("logUnilateralLabel").textContent = "Mono braccio";
    } else {
      el("logUnilateralLabel").textContent = "Mono-arto (mono braccio / mono gamba)";
    }
  }
}

function renderAll() {
  renderDashboard();
  renderExerciseSelects();
  renderExercisesList();
  renderPlanDays();
  renderSelectedDayPlan();
  renderHistory();
  updateUnilateralLabels();
  syncLogWithSelectedExercise(true);
  renderTimerDisplay();
}

function renderDashboard() {
  const today = todayISO();
  const todaySets = state.logs.filter((l) => String(l.log_date).slice(0, 10) === today).length;

  el("statTodaySets").textContent = String(todaySets);
  el("statDaysCount").textContent = String(state.days.length);
  el("statExercisesCount").textContent = String(state.exercises.length);

  const recent = state.logs.slice(0, 6);
  if (recent.length === 0) {
    el("dashboardRecentLogs").innerHTML = '<div class="muted">Nessuna serie registrata ancora.</div>';
    return;
  }

  el("dashboardRecentLogs").innerHTML = recent.map((log) => {
    const ex = getExerciseById(log.exercise_id);
    const exName = ex ? ex.name : "Esercizio";
    const uniLabel = getUnilateralLabel(ex?.muscle_group, Boolean(log.is_unilateral || ex?.is_unilateral));
    const rangeLabel = formatRepRange(log.rep_min ?? ex?.rep_min, log.rep_max ?? ex?.rep_max);
    return `
      <div class="list-item">
        <div>
          <strong>${escapeHtml(exName)}</strong>
          <div class="muted">${formatDateIT(log.log_date)} · Serie #${escapeHtml(log.set_number)}</div>
          <div>
            <span class="badge">${escapeHtml(log.weight_kg)} kg</span>
            <span class="badge">${escapeHtml(log.reps)} reps</span>
            ${uniLabel ? `<span class="badge badge-yellow">${escapeHtml(uniLabel)}</span>` : ""}
            ${rangeLabel ? `<span class="badge">${escapeHtml(rangeLabel)}</span>` : ""}
            ${log.notes ? `<span class="badge">${escapeHtml(log.notes)}</span>` : ""}
          </div>
        </div>
      </div>
    `;
  }).join("");
}

function renderExerciseSelects() {
  const optionsHtml = state.exercises.length === 0
    ? '<option value="">Aggiungi prima un esercizio</option>'
    : state.exercises.map((ex) => {
        const uni = getUnilateralLabel(ex.muscle_group, Boolean(ex.is_unilateral));
        const extra = [ex.sub_focus, uni].filter(Boolean).join(" · ");
        return `<option value="${escapeHtml(ex.id)}">${escapeHtml(ex.name)}${extra ? ` (${escapeHtml(extra)})` : ""}</option>`;
      }).join("");

  const prevPlanVal = el("planExerciseSelect").value;
  const prevLogVal = el("logExerciseSelect").value;
  const prevHistVal = el("historyFilterSelect").value;

  el("planExerciseSelect").innerHTML = optionsHtml;
  el("logExerciseSelect").innerHTML = optionsHtml;
  el("historyFilterSelect").innerHTML = '<option value="">Tutti gli esercizi</option>' + optionsHtml;

  if (prevPlanVal && state.exercises.some((e) => e.id === prevPlanVal)) {
    el("planExerciseSelect").value = prevPlanVal;
  }
  if (prevLogVal && state.exercises.some((e) => e.id === prevLogVal)) {
    el("logExerciseSelect").value = prevLogVal;
  }
  if (prevHistVal && state.exercises.some((e) => e.id === prevHistVal)) {
    el("historyFilterSelect").value = prevHistVal;
  }
}

function renderExercisesList() {
  if (state.exercises.length === 0) {
    el("exercisesList").innerHTML = '<div class="muted">Nessun esercizio a catalogo. Aggiungine uno qui sopra.</div>';
    return;
  }

  el("exercisesList").innerHTML = state.exercises.map((ex) => {
    const uniLabel = getUnilateralLabel(ex.muscle_group, Boolean(ex.is_unilateral));
    const rangeLabel = formatRepRange(ex.rep_min, ex.rep_max);
    const setsLabel = ex.default_sets ? `${ex.default_sets} serie` : "";
    const restLabel = ex.default_rest_seconds ? `rec ${ex.default_rest_seconds}s` : "";
    return `
      <div class="list-item">
        <div>
          <strong>${escapeHtml(ex.name)}</strong>
          <div>
            ${ex.muscle_group ? `<span class="badge">${escapeHtml(ex.muscle_group)}</span>` : ""}
            ${uniLabel ? `<span class="badge badge-yellow">${escapeHtml(uniLabel)}</span>` : ""}
            ${rangeLabel ? `<span class="badge">${escapeHtml(rangeLabel)}</span>` : ""}
            ${setsLabel ? `<span class="badge">${escapeHtml(setsLabel)}</span>` : ""}
            ${restLabel ? `<span class="badge">${escapeHtml(restLabel)}</span>` : ""}
            ${ex.sub_focus ? `<span class="badge">${escapeHtml(ex.sub_focus)}</span>` : ""}
            ${ex.equipment ? `<span class="badge">${escapeHtml(ex.equipment)}</span>` : ""}
          </div>
          ${ex.notes ? `<div class="muted" style="margin-top: 6px;">${escapeHtml(ex.notes)}</div>` : ""}
        </div>
        <button class="btn btn-danger" onclick="deleteExercise('${escapeHtml(ex.id)}')">Elimina</button>
      </div>
    `;
  }).join("");
}

async function addExercise() {
  el("exStatus").textContent = "";
  const name = el("exNameInput").value.trim();
  const muscle_group = el("exGroupInput").value;
  const sub_focus = el("exSubFocusInput").value.trim();
  const equipment = el("exEquipInput").value.trim();
  const default_sets = parseInt(el("exDefaultSetsInput").value, 10) || 3;
  const default_rest_seconds = parseInt(el("exDefaultRestInput").value, 10) || 90;
  const rep_min = parseInt(el("exRepMinInput").value, 10) || 4;
  const rep_max = parseInt(el("exRepMaxInput").value, 10) || 8;
  const is_unilateral = Boolean(el("exUnilateralInput").checked);
  const notes = el("exNotesInput").value.trim();

  if (!name) {
    el("exStatus").textContent = "Inserisci il nome dell'esercizio.";
    return;
  }

  const payload = {
    user_id: state.user.id,
    name,
    muscle_group,
    sub_focus: sub_focus || null,
    equipment: equipment || null,
    default_sets,
    default_rest_seconds,
    rep_min,
    rep_max,
    is_unilateral,
    notes: notes || null
  };

  let { error } = await supabaseClient.from("workout_exercises").insert(payload);
  if (error) {
    const fallbackRes = await supabaseClient.from("workout_exercises").insert({
      user_id: state.user.id,
      name,
      muscle_group,
      sub_focus: sub_focus || null,
      equipment: equipment || null,
      notes: notes || null
    });
    error = fallbackRes.error;
  }

  if (error) {
    el("exStatus").textContent = `Errore: ${error.message}`;
    return;
  }

  el("exNameInput").value = "";
  el("exSubFocusInput").value = "";
  el("exEquipInput").value = "";
  el("exNotesInput").value = "";
  el("exUnilateralInput").checked = false;
  el("exStatus").textContent = "Esercizio salvato.";
  await loadAllData();
}

async function deleteExercise(id) {
  const { error } = await supabaseClient.from("workout_exercises").delete().eq("id", id).eq("user_id", state.user.id);
  if (error) {
    alert(`Errore eliminazione: ${error.message}`);
    return;
  }
  await loadAllData();
}

function renderPlanDays() {
  if (state.days.length === 0) {
    el("dayPills").innerHTML = '<div class="muted">Nessuna sessione creata ancora.</div>';
    el("selectedDayEditor").classList.add("hidden");
    return;
  }

  el("dayPills").innerHTML = state.days.map((day) => {
    const active = day.id === state.selectedDayId ? "active" : "";
    return `<button class="pill ${active}" onclick="selectDay('${escapeHtml(day.id)}')">${escapeHtml(day.title)}</button>`;
  }).join("");

  el("selectedDayEditor").classList.remove("hidden");
}

function selectDay(dayId) {
  state.selectedDayId = dayId;
  renderPlanDays();
  renderSelectedDayPlan();
}

async function addDay() {
  el("planStatus").textContent = "";
  const title = el("dayTitleInput").value.trim();
  const focus = el("dayFocusInput").value.trim();

  if (!title) {
    el("planStatus").textContent = "Inserisci il nome della sessione.";
    return;
  }

  const { data, error } = await supabaseClient
    .from("workout_days")
    .insert({
      user_id: state.user.id,
      title,
      focus: focus || null
    })
    .select()
    .single();

  if (error) {
    el("planStatus").textContent = `Errore: ${error.message}`;
    return;
  }

  el("dayTitleInput").value = "";
  el("dayFocusInput").value = "";
  el("planStatus").textContent = "Sessione aggiunta.";
  if (data?.id) state.selectedDayId = data.id;
  await loadAllData();
}

function renderSelectedDayPlan() {
  const day = state.days.find((d) => d.id === state.selectedDayId);
  if (!day) {
    el("selectedDayEditor").classList.add("hidden");
    return;
  }

  el("selectedDayEditor").classList.remove("hidden");
  el("selectedDayTitle").textContent = day.focus ? `${day.title} — ${day.focus}` : day.title;

  const items = state.planItems.filter((item) => item.day_id === day.id);
  if (items.length === 0) {
    el("planItemsList").innerHTML = '<div class="muted">Nessun esercizio assegnato a questa sessione.</div>';
    return;
  }

  el("planItemsList").innerHTML = items.map((item) => {
    const ex = getExerciseById(item.exercise_id);
    const exName = ex ? ex.name : "Esercizio";
    const uniLabel = getUnilateralLabel(ex?.muscle_group, Boolean(ex?.is_unilateral));
    const rangeLabel = formatRepRange(item.rep_min, item.rep_max, item.target_reps);
    return `
      <div class="list-item">
        <div>
          <strong>${escapeHtml(exName)}</strong>
          <div>
            <span class="badge">${escapeHtml(item.target_sets)} serie</span>
            ${rangeLabel ? `<span class="badge badge-yellow">${escapeHtml(rangeLabel)}</span>` : ""}
            <span class="badge">rec ${escapeHtml(item.rest_seconds)}s</span>
            ${uniLabel ? `<span class="badge">${escapeHtml(uniLabel)}</span>` : ""}
          </div>
        </div>
        <button class="btn btn-danger" onclick="deletePlanItem('${escapeHtml(item.id)}')">Rimuovi</button>
      </div>
    `;
  }).join("");
}

async function addPlanItem() {
  if (!state.selectedDayId) return;
  const exercise_id = el("planExerciseSelect").value;
  const target_sets = parseInt(el("planSetsInput").value, 10) || 3;
  const rep_min = parseInt(el("planRepsMinInput").value, 10) || 4;
  const rep_max = parseInt(el("planRepsMaxInput").value, 10) || 8;
  const target_reps = `${rep_min}-${rep_max}`;
  const rest_seconds = parseInt(el("planRestInput").value, 10) || 90;

  if (!exercise_id) {
    alert("Seleziona un esercizio.");
    return;
  }

  const currentItems = state.planItems.filter((i) => i.day_id === state.selectedDayId);
  const payload = {
    user_id: state.user.id,
    day_id: state.selectedDayId,
    exercise_id,
    target_sets,
    target_reps,
    rep_min,
    rep_max,
    rest_seconds,
    sort_order: currentItems.length
  };

  let { error } = await supabaseClient.from("workout_plan_items").insert(payload);
  if (error) {
    const fallbackRes = await supabaseClient.from("workout_plan_items").insert({
      user_id: state.user.id,
      day_id: state.selectedDayId,
      exercise_id,
      target_sets,
      target_reps,
      rest_seconds,
      sort_order: currentItems.length
    });
    error = fallbackRes.error;
  }

  if (error) {
    alert(`Errore aggiunta esercizio: ${error.message}`);
    return;
  }

  await loadAllData();
}

async function deletePlanItem(id) {
  const { error } = await supabaseClient.from("workout_plan_items").delete().eq("id", id).eq("user_id", state.user.id);
  if (error) {
    alert(`Errore rimozione: ${error.message}`);
    return;
  }
  await loadAllData();
}

function syncLogWithSelectedExercise(applyDefaults = false) {
  const exId = el("logExerciseSelect")?.value;
  updateUnilateralLabels();

  if (!exId) {
    el("lastExerciseHint").textContent = "Nessun esercizio selezionato.";
    el("previousSetsList").innerHTML = "";
    el("timerSetsProgress").textContent = "Serie 0 / 0";
    return;
  }

  const ex = getExerciseById(exId);
  const planMatch = state.planItems.find((item) => item.exercise_id === exId);
  const targetSets = planMatch?.target_sets || ex?.default_sets || 3;
  const restSec = planMatch?.rest_seconds || ex?.default_rest_seconds || 90;
  const repMin = planMatch?.rep_min ?? ex?.rep_min ?? 4;
  const repMax = planMatch?.rep_max ?? ex?.rep_max ?? 8;

  if (applyDefaults) {
    if (el("logTargetSetsInput")) el("logTargetSetsInput").value = String(targetSets);
    if (el("logRepRangeMinInput")) el("logRepRangeMinInput").value = String(repMin);
    if (el("logRepRangeMaxInput")) el("logRepRangeMaxInput").value = String(repMax);
    if (el("restDurationInput")) el("restDurationInput").value = String(restSec);
    if (!state.timerInterval) {
      state.timerRemaining = restSec;
      renderTimerDisplay();
    }
    if (el("logUnilateralCheck")) {
      el("logUnilateralCheck").checked = Boolean(ex?.is_unilateral);
    }
  }

  const exLogs = state.logs.filter((l) => l.exercise_id === exId);
  const todayLogsCount = exLogs.filter((l) => String(l.log_date).slice(0, 10) === (el("logDateInput")?.value || todayISO())).length;
  const activeTargetSets = parseInt(el("logTargetSetsInput")?.value, 10) || targetSets;
  el("timerSetsProgress").textContent = `Serie ${todayLogsCount} / ${activeTargetSets}`;

  const currentSetNum = parseInt(el("logSetInput")?.value, 10) || 1;
  const sameSetPrev = exLogs.find((l) => Number(l.set_number) === currentSetNum) || exLogs[0] || null;

  if (!sameSetPrev) {
    el("lastExerciseHint").textContent = `Nessuna serie precedente registrata per ${ex?.name || "questo esercizio"}.`;
  } else {
    el("lastExerciseHint").innerHTML =
      `<strong>Riferimento precedente (${formatDateIT(sameSetPrev.log_date)} · Serie #${escapeHtml(sameSetPrev.set_number)}):</strong> ` +
      `<span class="badge badge-yellow">${escapeHtml(sameSetPrev.weight_kg)} kg</span>` +
      `<span class="badge">${escapeHtml(sameSetPrev.reps)} reps</span>`;
  }

  const recentForEx = exLogs.slice(0, 4);
  if (recentForEx.length === 0) {
    el("previousSetsList").innerHTML = '<div class="muted">Storico vuoto per questo esercizio.</div>';
  } else {
    el("previousSetsList").innerHTML = recentForEx.map((row) => `
      <div class="muted" style="margin-bottom: 4px;">
        • ${formatDateIT(row.log_date)} — Serie #${escapeHtml(row.set_number)}: <strong>${escapeHtml(row.weight_kg)} kg</strong> × <strong>${escapeHtml(row.reps)} reps</strong>
        ${row.notes ? ` (${escapeHtml(row.notes)})` : ""}
      </div>
    `).join("");
  }
}

async function saveLog() {
  el("logStatus").textContent = "";
  const log_date = el("logDateInput").value || todayISO();
  const exercise_id = el("logExerciseSelect").value;
  const set_number = parseInt(el("logSetInput").value, 10) || 1;
  const weight_kg = parseFloat(el("logWeightInput").value);
  const reps = parseInt(el("logRepsInput").value, 10);
  const rep_min = parseInt(el("logRepRangeMinInput").value, 10) || null;
  const rep_max = parseInt(el("logRepRangeMaxInput").value, 10) || null;
  const is_unilateral = Boolean(el("logUnilateralCheck")?.checked);
  const notes = el("logNotesInput").value.trim();

  if (!exercise_id) {
    el("logStatus").textContent = "Seleziona un esercizio.";
    return;
  }
  if (Number.isNaN(weight_kg) || Number.isNaN(reps)) {
    el("logStatus").textContent = "Inserisci carico (kg) e ripetizioni.";
    return;
  }

  const fullPayload = {
    user_id: state.user.id,
    exercise_id,
    log_date,
    set_number,
    weight_kg,
    reps,
    rep_min,
    rep_max,
    is_unilateral,
    notes: notes || null
  };

  let { error } = await supabaseClient.from("workout_logs").insert(fullPayload);
  if (error) {
    const fallbackRes = await supabaseClient.from("workout_logs").insert({
      user_id: state.user.id,
      exercise_id,
      log_date,
      set_number,
      weight_kg,
      reps,
      notes: notes || null
    });
    error = fallbackRes.error;
  }

  if (error) {
    el("logStatus").textContent = `Errore salvataggio: ${error.message}`;
    return;
  }

  const targetSets = parseInt(el("logTargetSetsInput")?.value, 10) || 3;
  const nextSet = set_number < targetSets ? set_number + 1 : 1;
  el("logSetInput").value = String(nextSet);
  el("logNotesInput").value = "";
  el("logStatus").textContent = "Serie salvata!";

  await loadAllData();

  if (el("autoStartTimerCheck")?.checked) {
    const restSec = parseInt(el("restDurationInput")?.value, 10) || 90;
    startTimer(restSec);
  }
}

async function deleteLog(id) {
  const { error } = await supabaseClient.from("workout_logs").delete().eq("id", id).eq("user_id", state.user.id);
  if (error) {
    alert(`Errore eliminazione serie: ${error.message}`);
    return;
  }
  await loadAllData();
}

function renderHistory() {
  const filterExId = el("historyFilterSelect").value;
  const filtered = filterExId
    ? state.logs.filter((l) => l.exercise_id === filterExId)
    : state.logs;

  if (filtered.length === 0) {
    el("historyList").innerHTML = '<div class="muted">Nessuna serie trovata per il filtro selezionato.</div>';
    return;
  }

  el("historyList").innerHTML = filtered.map((log) => {
    const ex = getExerciseById(log.exercise_id);
    const exName = ex ? ex.name : "Esercizio";
    const uniLabel = getUnilateralLabel(ex?.muscle_group, Boolean(log.is_unilateral || ex?.is_unilateral));
    const rangeLabel = formatRepRange(log.rep_min ?? ex?.rep_min, log.rep_max ?? ex?.rep_max);
    return `
      <div class="list-item">
        <div>
          <strong>${escapeHtml(exName)}</strong>
          <div class="muted">${formatDateIT(log.log_date)} · Serie #${escapeHtml(log.set_number)}</div>
          <div>
            <span class="badge">${escapeHtml(log.weight_kg)} kg</span>
            <span class="badge">${escapeHtml(log.reps)} reps</span>
            ${uniLabel ? `<span class="badge badge-yellow">${escapeHtml(uniLabel)}</span>` : ""}
            ${rangeLabel ? `<span class="badge">${escapeHtml(rangeLabel)}</span>` : ""}
            ${log.notes ? `<span class="badge">${escapeHtml(log.notes)}</span>` : ""}
          </div>
        </div>
        <button class="btn btn-danger" onclick="deleteLog('${escapeHtml(log.id)}')">Elimina</button>
      </div>
    `;
  }).join("");
}

function bindEvents() {
  syncLogoAssets();
  initLinks();

  el("loginBtn").addEventListener("click", signIn);
  el("signupBtn").addEventListener("click", signUp);
  el("logoutBtn").addEventListener("click", signOut);

  document.querySelectorAll(".tab-btn").forEach((btn) => {
    btn.addEventListener("click", () => setActiveTab(btn.dataset.tab));
  });

  el("quickGoLogBtn").addEventListener("click", () => setActiveTab("log"));
  el("addDayBtn").addEventListener("click", addDay);
  el("addPlanItemBtn").addEventListener("click", addPlanItem);
  el("addExerciseBtn").addEventListener("click", addExercise);
  el("exGroupInput").addEventListener("change", updateUnilateralLabels);

  el("saveLogBtn").addEventListener("click", saveLog);
  el("logExerciseSelect").addEventListener("change", () => syncLogWithSelectedExercise(true));
  el("logSetInput").addEventListener("input", () => syncLogWithSelectedExercise(false));
  el("logTargetSetsInput").addEventListener("input", () => syncLogWithSelectedExercise(false));
  el("logDateInput").addEventListener("change", () => syncLogWithSelectedExercise(false));
  el("historyFilterSelect").addEventListener("change", renderHistory);

  el("startTimerBtn").addEventListener("click", () => {
    const sec = parseInt(el("restDurationInput").value, 10) || 90;
    startTimer(sec);
  });
  el("pauseTimerBtn").addEventListener("click", pauseTimer);
  el("resetTimerBtn").addEventListener("click", resetTimer);

  supabaseClient.auth.onAuthStateChange((_event, session) => {
    handleAuthSession(session);
  });

  supabaseClient.auth.getSession().then(({ data }) => {
    handleAuthSession(data?.session || null);
  });
}

document.addEventListener("DOMContentLoaded", bindEvents);
