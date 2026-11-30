let selectedZoneMode = "ALL";
let filteredQuestions = [];
let currentIndex = 0;
let currentStep = 1; // 1: 도 맞추기, 2: 폴리곤 클릭, 3: 특성 맞추기
let score = 0;
let isFirstTryAll = true;
let isMapLoaded = false;

let svg, mapGroup, zoomBehavior, projection, pathGenerator;
let municipalitiesData = [];
let currentZoomTransform = d3.zoomIdentity;
const TOPOJSON_URL = "https://raw.githubusercontent.com/southkorea/southkorea-maps/master/kostat/2018/json/skorea-municipalities-2018-topo.json";

const modeSelectScreen = document.getElementById("mode-select-screen");
const appContainer = document.getElementById("app-container");
const currentZoneLabel = document.getElementById("current-zone-label");
const changeZoneBtn = document.getElementById("change-zone-btn");
const resetZoomBtn = document.getElementById("reset-zoom-btn");

const loadingMsg = document.getElementById("loading-msg");
const currentNumEl = document.getElementById("current-num");
const totalNumEl = document.getElementById("total-num");
const scoreNumEl = document.getElementById("score-num");
const mapGuideText = document.getElementById("map-guide-text");

const targetRegionEl = document.getElementById("target-region");
const targetZoneBadge = document.getElementById("target-zone-badge");

const step1Box = document.getElementById("step-1");
const step2Box = document.getElementById("step-2");
const step3Box = document.getElementById("step-3");
const step2Prefix = document.getElementById("step2-prefix");
const step3Prefix = document.getElementById("step3-prefix");

const provinceInput = document.getElementById("province-input");
const checkProvinceBtn = document.getElementById("check-province-btn");
const step2RegionName = document.getElementById("step2-region-name");

const traitTextMode = document.getElementById("trait-text-mode");
const traitChoiceMode = document.getElementById("trait-choice-mode");
const traitInput = document.getElementById("trait-input");
const checkTraitBtn = document.getElementById("check-trait-btn");
const choicesContainer = document.getElementById("choices-container");

const feedbackBox = document.getElementById("feedback-box");
const nextBtn = document.getElementById("next-btn");

// 권역 선택 버튼 이벤트 연결
document.querySelectorAll(".mode-btn").forEach((btn) => {
  btn.addEventListener("click", async () => {
    selectedZoneMode = btn.getAttribute("data-zone");
    currentZoneLabel.textContent = selectedZoneMode === "ALL" ? "전체 권역" : selectedZoneMode;

    modeSelectScreen.classList.add("hidden");
    appContainer.classList.remove("hidden");

    if (!isMapLoaded) {
      await loadKoreaMap();
    }
    startQuiz();
  });
});

changeZoneBtn.addEventListener("click", () => {
  appContainer.classList.add("hidden");
  modeSelectScreen.classList.remove("hidden");
});

resetZoomBtn.addEventListener("click", () => {
  if (svg && zoomBehavior) {
    svg.transition().duration(500).call(zoomBehavior.transform, currentZoomTransform);
  }
});

async function loadKoreaMap() {
  try {
    const topoData = await d3.json(TOPOJSON_URL);
    const objectKey = Object.keys(topoData.objects)[0];
    const geojson = topojson.feature(topoData, topoData.objects[objectKey]);
    municipalitiesData = geojson.features;

    const width = 560;
    const height = 580;

    svg = d3.select("#korea-map")
      .attr("viewBox", `0 0 ${width} ${height}`);

    mapGroup = svg.append("g").attr("id", "map-g");

    zoomBehavior = d3.zoom()
      .scaleExtent([0.9, 10])
      .on("zoom", (event) => {
        mapGroup.attr("transform", event.transform);
      });

    svg.call(zoomBehavior);

    projection = d3.geoMercator().fitExtent([[20, 20], [width - 20, height - 20]], geojson);
    pathGenerator = d3.geoPath().projection(projection);

    mapGroup.selectAll("path.municipality")
      .data(municipalitiesData)
      .enter()
      .append("path")
      .attr("class", "municipality")
      .attr("d", pathGenerator)
      .on("click", function (event, d) {
        if (event.defaultPrevented) return;
        handlePolygonClick(d, this);
      });

    const provBorders = topojson.mesh(topoData, topoData.objects[objectKey], (a, b) => {
      return a.properties.code.slice(0, 2) !== b.properties.code.slice(0, 2);
    });

    mapGroup.append("path")
      .datum(provBorders)
      .attr("class", "province-border")
      .attr("d", pathGenerator);

    loadingMsg.style.display = "none";
    isMapLoaded = true;
  } catch (err) {
    loadingMsg.textContent = "지도 데이터를 불러오지 못했습니다. 인터넷 연결을 확인해주세요.";
    console.error(err);
  }
}

function shuffleArray(array) {
  return [...array].sort(() => Math.random() - 0.5);
}

function startQuiz() {
  const baseList = selectedZoneMode === "ALL"
    ? quizData
    : quizData.filter((item) => item.zone === selectedZoneMode);

  filteredQuestions = shuffleArray(baseList);
  currentIndex = 0;
  score = 0;
  scoreNumEl.textContent = score;
  totalNumEl.textContent = filteredQuestions.length;

  loadQuestion(currentIndex);
}

function loadQuestion(index) {
  const data = filteredQuestions[index];
  isFirstTryAll = true;

  currentNumEl.textContent = index + 1;
  targetRegionEl.textContent = data.region;
  step2RegionName.textContent = data.region;

  // 지도 초기화
  mapGroup.selectAll("path.municipality").attr("class", "municipality");
  mapGroup.selectAll(".special-marker").remove();

  provinceInput.value = "";
  traitInput.value = "";
  traitTextMode.classList.remove("hidden");
  traitChoiceMode.classList.add("hidden");
  feedbackBox.classList.add("hidden");
  nextBtn.classList.add("hidden");

  // [핵심 분기]
  if (selectedZoneMode === "ALL") {
    // 1. '전체 권역' 선택 시: 1단계(도 맞추기) -> 2단계(도 확대 후 폴리곤 클릭) -> 3단계(특성)
    currentStep = 1;
    targetZoneBadge.textContent = "1단계: 시·도 추리";
    step2Prefix.textContent = "2단계:";
    step3Prefix.textContent = "3단계:";
    mapGuideText.textContent = "1단계: 어느 도(광역자치단체)에 속하는지 입력하세요";

    currentZoomTransform = d3.zoomIdentity;
    svg.transition().duration(500).call(zoomBehavior.transform, currentZoomTransform);

    step1Box.classList.remove("hidden");
    step2Box.classList.add("hidden");
    step3Box.classList.add("hidden");
    provinceInput.focus();
  } else {
    // 2. 특정 권역(수도권, 호남권 등) 선택 시: 도 질문 생략 -> 바로 해당 권역 확대 지도 + 폴리곤 클릭!
    currentStep = 2;
    targetZoneBadge.textContent = `${selectedZoneMode} 집중 학습`;
    step2Prefix.textContent = "1단계:";
    step3Prefix.textContent = "2단계:";
    mapGuideText.textContent = `확대된 ${selectedZoneMode} 지도에서 [${data.region}] 구역을 클릭하세요`;

    zoomToProvince(data);

    step1Box.classList.add("hidden");
    step2Box.classList.remove("hidden");
    step3Box.classList.add("hidden");
  }
}

function renderSpecialMarkers(specialList) {
  specialList.forEach((sp) => {
    const coords = projection([sp.specialPoint.lon, sp.specialPoint.lat]);
    if (coords) {
      mapGroup.append("circle")
        .attr("class", "special-marker")
        .attr("cx", coords[0])
        .attr("cy", coords[1])
        .attr("r", 3.5)
        .on("click", function (event) {
          event.stopPropagation();
          handleSpecialClick(sp, this);
        });
    }
  });
}

function showFeedback(message, type) {
  feedbackBox.innerHTML = message;
  feedbackBox.className = `feedback ${type}`;
  feedbackBox.classList.remove("hidden");
}

// [전체 권역 모드 1단계] 도 / 광역시 검증
function checkProvince() {
  const userAns = provinceInput.value.trim().replace(/\s+/g, "");
  const data = filteredQuestions[currentIndex];

  if (!userAns) return;

  const isCorrect = data.aliases.some((alias) => alias.replace(/\s+/g, "") === userAns);

  if (isCorrect) {
    showFeedback(`정답입니다! <strong>${data.aliases[0]} (${data.zone})</strong> 영역을 확대합니다.`, "success");
    targetZoneBadge.textContent = `${data.aliases[0]} (${data.zone})`;
    mapGuideText.textContent = `2단계: 확대된 백지도에서 [${data.region}] 폴리곤을 클릭하세요`;

    zoomToProvince(data);

    step1Box.classList.add("hidden");
    step2Box.classList.remove("hidden");
    currentStep = 2;
  } else {
    isFirstTryAll = false;
    showFeedback(`'${provinceInput.value}'은(는) 맞지 않습니다. 다시 생각해보세요!`, "error");
    provinceInput.value = "";
    provinceInput.focus();
  }
}

// 해당 권역 시·도 폴리곤 활성화 및 자동 줌인
function zoomToProvince(data) {
  const activeFeatures = municipalitiesData.filter((f) =>
    data.provCodes.includes(f.properties.code.slice(0, 2))
  );

  mapGroup.selectAll("path.municipality")
    .classed("active-prov", (d) => data.provCodes.includes(d.properties.code.slice(0, 2)));

  const specialItems = quizData.filter((item) => item.zone === data.zone && item.specialPoint);
  renderSpecialMarkers(specialItems);

  const collection = { type: "FeatureCollection", features: activeFeatures };
  const bounds = pathGenerator.bounds(collection);

  let [[x0, y0], [x1, y1]] = bounds;
  if (data.zone === "제주권") { x0 -= 30; y1 += 45; }
  if (data.zone === "영남권") { x1 += 35; }

  const width = 560;
  const height = 580;
  const dx = x1 - x0;
  const dy = y1 - y0;
  const x = (x0 + x1) / 2;
  const y = (y0 + y1) / 2;
  const scale = Math.min(6, 0.82 / Math.max(dx / width, dy / height));
  const translate = [width / 2 - scale * x, height / 2 - scale * y];

  currentZoomTransform = d3.zoomIdentity.translate(translate[0], translate[1]).scale(scale);
  svg.transition().duration(750).call(zoomBehavior.transform, currentZoomTransform);
}

// 시·군·구 폴리곤 클릭 판별
function handlePolygonClick(feature, element) {
  if (currentStep !== 2) return;

  const data = filteredQuestions[currentIndex];
  const clickedProvCode = feature.properties.code.slice(0, 2);
  const clickedName = feature.properties.name;

  // 현재 활성화된 권역 외의 폴리곤 클릭 무시
  if (!data.provCodes.includes(clickedProvCode)) return;

  // 특수 마커(독도, 한라산 등)가 정답인데 일반 폴리곤을 눌렀을 때
  if (data.specialPoint) {
    isFirstTryAll = false;
    d3.select(element).classed("wrong-city", true);
    showFeedback(`여기는 <strong>${clickedName}</strong>입니다. 지도에 표시된 파란 점을 눌러보세요!`, "error");
    setTimeout(() => d3.select(element).classed("wrong-city", false), 700);
    return;
  }

  let isMatch = false;
  if (data.targetProvCode && clickedProvCode === data.targetProvCode) {
    isMatch = true;
  } else if (data.targetNames && data.targetNames.includes(clickedName)) {
    if (data.provCodes.includes(clickedProvCode)) {
      isMatch = true;
    }
  }

  if (isMatch) {
    mapGroup.selectAll("path.municipality")
      .filter((d) => {
        if (data.targetProvCode) return d.properties.code.slice(0, 2) === data.targetProvCode;
        return data.targetNames.includes(d.properties.name) && data.provCodes.includes(d.properties.code.slice(0, 2));
      })
      .classed("correct-city", true);

    proceedToTraitStep(data);
  } else {
    isFirstTryAll = false;
    d3.select(element).classed("wrong-city", true);
    showFeedback(`틀렸습니다! 클릭한 곳은 <strong>${clickedName}</strong>입니다. 다시 찾아보세요!`, "error");
    setTimeout(() => d3.select(element).classed("wrong-city", false), 750);
  }
}

// 특수 지역 마커 클릭 판별
function handleSpecialClick(clickedSpecial, element) {
  if (currentStep !== 2) return;
  const data = filteredQuestions[currentIndex];

  if (clickedSpecial.id === data.id) {
    d3.select(element).classed("correct-city", true);
    proceedToTraitStep(data);
  } else {
    isFirstTryAll = false;
    d3.select(element).classed("wrong-city", true);
    showFeedback(`여기는 <strong>${clickedSpecial.region}</strong>입니다. 다시 클릭해보세요!`, "error");
    setTimeout(() => d3.select(element).classed("wrong-city", false), 750);
  }
}

// 지역 특성 맞추기 단계로 이동
function proceedToTraitStep(data) {
  showFeedback(`정확합니다! <strong>${data.region}</strong> 위치를 맞혔습니다.`, "success");
  mapGuideText.textContent = "학습지에 정리된 지역 특성을 입력하세요";
  step2Box.classList.add("hidden");
  step3Box.classList.remove("hidden");
  currentStep = 3;
  traitInput.focus();
}

// 지역 특성 주관식 검증
function checkTraitText() {
  const userAns = traitInput.value.trim();
  const data = filteredQuestions[currentIndex];

  if (!userAns) return;

  const hasKeyword = data.keywords.some((kw) => userAns.includes(kw));

  if (hasKeyword) {
    if (isFirstTryAll) {
      score++;
      scoreNumEl.textContent = score;
    }
    finishQuestion(`완벽합니다! 🎉<br>📌 학습지 내용: <strong>${data.summary}</strong>`, "success");
  } else {
    isFirstTryAll = false;
    showFeedback("입력한 내용에 핵심 키워드가 부족합니다. 아래 보기에서 골라보세요!", "error");
    traitTextMode.classList.add("hidden");
    traitChoiceMode.classList.remove("hidden");
    renderChoices(data);
  }
}

// 4지선다 보기 생성
function renderChoices(data) {
  choicesContainer.innerHTML = "";
  const options = shuffleArray([data.summary, ...data.distractors]);

  options.forEach((optionText) => {
    const btn = document.createElement("button");
    btn.className = "choice-btn";
    btn.textContent = optionText;
    btn.addEventListener("click", () => handleChoiceClick(optionText, data));
    choicesContainer.appendChild(btn);
  });
}

function handleChoiceClick(selectedText, data) {
  if (selectedText === data.summary) {
    finishQuestion(`정답입니다! 👍<br>📌 학습지 내용: <strong>${data.summary}</strong>`, "success");
  } else {
    finishQuestion(
      `오답입니다! 정답을 확인하고 암기해보세요.<br>✅ <strong>${data.region}</strong>: ${data.summary}`,
      "error"
    );
  }
}

function finishQuestion(message, type) {
  showFeedback(message, type);
  step3Box.classList.add("hidden");
  nextBtn.classList.remove("hidden");
  nextBtn.focus();
}

checkProvinceBtn.addEventListener("click", checkProvince);
provinceInput.addEventListener("keypress", (e) => {
  if (e.key === "Enter") checkProvince();
});
checkTraitBtn.addEventListener("click", checkTraitText);
traitInput.addEventListener("keypress", (e) => {
  if (e.key === "Enter") checkTraitText();
});
nextBtn.addEventListener("click", () => {
  currentIndex++;
  if (currentIndex < filteredQuestions.length) {
    loadQuestion(currentIndex);
  } else {
    alert(`선택한 권역의 모든 문제를 완료했습니다! (원큐 정답: ${score} / ${filteredQuestions.length})\n처음부터 다시 섞어서 시작합니다.`);
    startQuiz();
  }
});