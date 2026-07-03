// ============================================================
//  School Board – App Controller
//  공휴일 API: 공공데이터포털 (API_KEY는 window.APP_CONFIG.HOLIDAY_API_KEY 로 주입)
//  fallback:  holidays.json
// ============================================================

class App {
    constructor() {
        this.currentPeriodId  = null;
        this.currentStudentId = null;
        this.ui = new UIManager();

        // ── 캘린더 상태 ──
        this.selectedDate    = null;   // "YYYY-MM-DD"  현재 선택 날짜
        this.currentMonthStr = null;   // "YYYY-MM-DD"  현재 달 (1일 기준)

        // ── 공휴일 ──
        this.holidayCache = {};        // 월별 공휴일 캐시 { "YYYY-MM": [...] }
        this.fallbackHolidays = [];    // 검색용 fallback 전체 데이터

        // ── 기타 ──
        this.midnightTimer = null;
        this.clockInterval = null;
        this.ddayList      = [];
        this.selectedTaskMonth = new Date().getMonth() + 1; // 1~12, 0=전체
    }

    // ============================================================
    //  초기화
    // ============================================================
    async init() {
        await db.init();
        await this.loadInitialData();

        // 검색용 fallback 데이터 1회 로드
        await this.loadFallbackHolidays();

        // 연도/월 드롭다운 채우기
        this.populateCalYearSelect();

        // 이벤트 바인딩
        this.bindEvents();

        // 오늘 날짜 선택 & 달력 렌더 (비동기)
        await this.goToToday();

        // 자정 자동 갱신
        this.setupMidnightTimer();

        // 시계 시작
        this.startClock();

        // D-Day 로드
        this.loadDdays();
    }

    // ============================================================
    //  날짜 유틸
    // ============================================================
    getToday() {
        const now = new Date();
        return this.formatDate(now);
    }

    formatDate(dateObj) {
        const y = dateObj.getFullYear();
        const m = String(dateObj.getMonth() + 1).padStart(2, '0');
        const d = String(dateObj.getDate()).padStart(2, '0');
        return `${y}-${m}-${d}`;
    }

    /** YYYY-MM-DD → 해당 달의 1일 YYYY-MM-DD */
    toFirstOfMonth(dateStr) {
        const d = new Date(dateStr + 'T00:00:00');
        d.setDate(1);
        return this.formatDate(d);
    }

    // ============================================================
    //  시계
    // ============================================================
    startClock() {
        const update = () => {
            const now  = new Date();
            const h    = now.getHours();
            const mm   = String(now.getMinutes()).padStart(2, '0');
            const ss   = String(now.getSeconds()).padStart(2, '0');
            const ampm = h < 12 ? '오전' : '오후';
            const hh   = String(h % 12 || 12).padStart(2, '0');
            const days = ['일', '월', '화', '수', '목', '금', '토'];

            const el1 = document.getElementById('clockTime');
            const el2 = document.getElementById('clockDate');
            if (el1) el1.textContent = `${ampm} ${hh}:${mm}:${ss}`;
            if (el2) el2.textContent = `${now.getFullYear()}년 ${now.getMonth() + 1}월 ${now.getDate()}일 ${days[now.getDay()]}요일`;
        };
        update();
        this.clockInterval = setInterval(update, 1000);
    }

    // ============================================================
    //  달력 네비게이션
    // ============================================================

    /** 오늘 날짜 선택 + 이번 달로 이동 */
    async goToToday() {
        const todayStr = this.getToday();
        this.selectedDate    = todayStr;
        this.currentMonthStr = this.toFirstOfMonth(todayStr);
        await this.updateCalendarAndTodo();
    }

    // goToToday의 alias
    selectToday() { this.goToToday(); }

    /** 월 오프셋 이동 (+1 or -1) */
    async changeMonth(offset) {
        const d = new Date(this.currentMonthStr + 'T00:00:00');
        d.setMonth(d.getMonth() + offset);
        this.currentMonthStr = this.formatDate(d);
        await this.updateCalendarAndTodo();
    }

    /** 특정 연도/월로 이동 */
    async goToMonth(year, month) {
        const y = parseInt(year);
        const m = parseInt(month);
        this.currentMonthStr = `${y}-${String(m).padStart(2, '0')}-01`;
        await this.updateCalendarAndTodo();
    }

    /** 날짜 클릭 */
    async changeDate(newDateStr) {
        this.selectedDate    = newDateStr;
        this.currentMonthStr = this.toFirstOfMonth(newDateStr);
        await this.updateCalendarAndTodo();
    }

    // ============================================================
    //  연도 드롭다운 채우기
    // ============================================================
    populateCalYearSelect() {
        const yearSel = document.getElementById('calYearSelect');
        if (!yearSel) return;
        const now     = new Date().getFullYear();
        yearSel.innerHTML = '';
        for (let y = now - 2; y <= now + 3; y++) {
            const opt = document.createElement('option');
            opt.value       = y;
            opt.textContent = `${y}년`;
            if (y === now) opt.selected = true;
            yearSel.appendChild(opt);
        }
    }

    // ============================================================
    //  공휴일 데이터 (함수 분리 요구사항 적용)
    // ============================================================

    async loadFallbackHolidays() {
        try {
            const res = await fetch('holidays.json');
            if (res.ok) {
                this.fallbackHolidays = await res.json();
            }
        } catch (err) {
            console.error('fallback json load failed', err);
        }
    }

    getHolidayCache(year, month) {
        const key = `${year}-${String(month).padStart(2, '0')}`;
        return this.holidayCache[key] || null;
    }

    async loadHoliday(year, month) {
        const key = `${year}-${String(month).padStart(2, '0')}`;
        
        // 캐시 확인
        const cached = this.getHolidayCache(year, month);
        if (cached) return cached;
        
        // API 또는 fallback에서 호출
        let holidays = await this.fetchHoliday(year, month);
        
        // 캐시에 저장
        this.holidayCache[key] = holidays;
        return holidays;
    }

    async fetchHoliday(year, month) {
        try {
            const apiKey = (typeof window !== 'undefined' && window.APP_CONFIG && window.APP_CONFIG.HOLIDAY_API_KEY) || null;
            if (apiKey) {
                const url = `https://apis.data.go.kr/B090041/openapi/service/SpcdeInfoService/getRestDeInfo`
                          + `?serviceKey=${apiKey}&solYear=${year}&solMonth=${String(month).padStart(2,'0')}&numOfRows=50&_type=json`;
                const res  = await fetch(url);
                const json = await res.json();
                const items = json?.response?.body?.items?.item;
                const all = [];
                if (items) {
                    const arr = Array.isArray(items) ? items : [items];
                    arr.forEach(item => {
                        const ds = String(item.locdate);
                        all.push({
                            date: `${ds.slice(0,4)}-${ds.slice(4,6)}-${ds.slice(6,8)}`,
                            name: item.dateName
                        });
                    });
                }
                return all;
            }
        } catch (err) {
            console.warn(`[${year}-${month}] 공공데이터 API 실패, 로컬 데이터로 폴백합니다.`, err);
        }

        // Fallback: 하드코딩된 2026년 공휴일 데이터 (API 및 파일 오류 대비)
        const hardcodedHolidays = [
            { date: '2026-01-01', name: '1월1일' },
            { date: '2026-02-16', name: '설날' },
            { date: '2026-02-17', name: '설날' },
            { date: '2026-02-18', name: '설날' },
            { date: '2026-03-01', name: '삼일절' },
            { date: '2026-05-05', name: '어린이날' },
            { date: '2026-05-24', name: '부처님오신날' },
            { date: '2026-05-25', name: '대체공휴일' },
            { date: '2026-06-06', name: '현충일' },
            { date: '2026-08-15', name: '광복절' },
            { date: '2026-08-17', name: '대체공휴일' },
            { date: '2026-09-24', name: '추석' },
            { date: '2026-09-25', name: '추석' },
            { date: '2026-09-26', name: '추석' },
            { date: '2026-10-03', name: '개천절' },
            { date: '2026-10-05', name: '대체공휴일' },
            { date: '2026-10-09', name: '한글날' },
            { date: '2026-12-25', name: '기독탄신일' }
        ];

        const prefix = `${year}-${String(month).padStart(2, '0')}`;
        
        // 1. 하드코딩 데이터 먼저 필터링
        let results = hardcodedHolidays.filter(h => h.date.startsWith(prefix));
        
        // 2. 만약 holidays.json 데이터가 성공적으로 로드되었다면 합치기 (중복 제거)
        if (this.fallbackHolidays && this.fallbackHolidays.length > 0) {
            const jsonResults = this.fallbackHolidays.filter(h => h.date.startsWith(prefix));
            jsonResults.forEach(jh => {
                if (!results.find(rh => rh.date === jh.date)) {
                    results.push(jh);
                }
            });
        }
        
        return results;
    }

    // ============================================================
    //  달력 + 할일 렌더링 래퍼
    // ============================================================
    async updateCalendarAndTodo() {
        // 1. 현재 월의 공휴일 확보
        const d = new Date(this.currentMonthStr + 'T00:00:00');
        const year = d.getFullYear();
        const month = d.getMonth() + 1;
        const currentHolidays = await this.loadHoliday(year, month);
        
        // 1-1. 이번 달 일정(tasks: type 'schedule') 가져오기
        const allTasks = await db.getByIndex('tasks', 'periodId', this.currentPeriodId);
        const prefix = `${year}-${String(month).padStart(2, '0')}`;
        const currentSchedules = allTasks.filter(t => (t.type === 'schedule' || t.type === 'calendar_schedule') && (t.deadline || t.startDate).startsWith(prefix));
        
        // 2. 렌더링
        this.ui.renderCalendar(
            this.currentMonthStr,
            this.selectedDate,
            currentHolidays,
            currentSchedules
        );
        this.loadTodos();

        // 3. 전체 일정 페이지 렌더링
        if (window.scheduleService && this.ui.renderCalendarSchedulesPage) {
            const allCalSchedules = await window.scheduleService.getSchedules(this.currentPeriodId);
            this.ui.renderCalendarSchedulesPage(allCalSchedules);
        }
    }

    // ============================================================
    //  할일(Task) 로드 및 삭제
    // ============================================================
    async loadTodos() {
        if (!this.currentPeriodId) return;
        const allTasks     = await db.getByIndex('tasks', 'periodId', this.currentPeriodId);
        const filteredTasks = allTasks.filter(t => t.deadline === this.selectedDate);
        this.ui.renderTodo(filteredTasks, this.selectedDate);
    }

    async deleteTask(taskId) {
        if (!confirm('해당 일정을 삭제하시겠습니까?')) return;
        await db.delete('tasks', taskId);
        this.updateCalendarAndTodo();
    }

    // 수업관리 탭에서 삭제
    async deleteTaskFromBoard(taskId) {
        if (!confirm('이 수업을 삭제하시겠습니까?')) return;
        await db.delete('tasks', taskId);
        await this.loadPeriodData();
        this.updateCalendarAndTodo();
    }

    // 수업관리 탭에서 수정 (editingTaskId 세팅 후 모달 오픈)
    editTask(taskId, tasks) {
        const task = tasks.find(t => t.id === taskId);
        if (!task) return;
        this.editingTaskId = taskId;
        const taskModal = document.getElementById('taskModal');
        const titleEl   = document.getElementById('taskModalTitle');
        if (titleEl) titleEl.textContent = '수업 수정';
        document.getElementById('taskTitleInput').value    = task.title;
        document.getElementById('taskDeadlineInput').value = task.deadline;
        document.getElementById('taskCategoryInput').value = task.category || '';
        document.getElementById('taskMemoInput').value     = task.memo || '';
        if (taskModal) taskModal.style.display = 'flex';
    }

    // ── 일정 추가/수정 관련 메서드 ──
    editSchedule(id, schedules) {
        const schedule = schedules.find(s => s.id === id);
        if (!schedule) return;
        this.editingScheduleId = id;
        document.getElementById('scheduleModalTitle').textContent = '일정 수정';
        document.getElementById('scheduleTitleInput').value = schedule.title || '';
        document.getElementById('scheduleCategoryInput').value = schedule.category || '학사일정';
        document.getElementById('scheduleStartDateInput').value = schedule.startDate || schedule.deadline;
        document.getElementById('scheduleEndDateInput').value = schedule.endDate || '';
        document.getElementById('scheduleAllDayInput').checked = !!schedule.isAllDay;
        document.getElementById('scheduleStartTimeInput').value = schedule.startTime || '';
        document.getElementById('scheduleEndTimeInput').value = schedule.endTime || '';
        document.getElementById('scheduleMemoInput').value = schedule.memo || '';
        document.getElementById('scheduleModal').style.display = 'flex';
    }

    async deleteSchedule(id) {
        if (!confirm('해당 일정을 삭제하시겠습니까?')) return;
        if (window.scheduleService) {
            await window.scheduleService.deleteSchedule(id);
            this.updateCalendarAndTodo();
        }
    }

    // ============================================================
    //  자정 타이머
    // ============================================================
    setupMidnightTimer() {
        if (this.midnightTimer) clearTimeout(this.midnightTimer);
        const now       = new Date();
        const tomorrow  = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
        const ms        = tomorrow.getTime() - now.getTime();
        this.midnightTimer = setTimeout(async () => {
            await this.goToToday();
            this.setupMidnightTimer();
        }, ms);
    }

    // ============================================================
    //  D-Day
    // ============================================================
    loadDdays() {
        const saved    = localStorage.getItem('schoolboard_ddays');
        this.ddayList  = saved ? JSON.parse(saved) : [];
        this.ui.renderDdayList(this.ddayList);
    }

    saveDdays() {
        localStorage.setItem('schoolboard_ddays', JSON.stringify(this.ddayList));
        this.ui.renderDdayList(this.ddayList);
    }

    addDday(name, date) {
        this.ddayList.push({ id: Date.now().toString(), name, date });
        this.saveDdays();
    }

    deleteDday(id) {
        this.ddayList = this.ddayList.filter(d => d.id !== id);
        this.saveDdays();
    }

    // ============================================================
    //  초기 데이터 로드
    // ============================================================
    async loadInitialData() {
        let periods = await db.getAll('periods');
        if (periods.length === 0) {
            const defaultPeriod = { id: 'p_2026', year: 2026, grade: 3, isArchived: false };
            await db.add('periods', defaultPeriod);
            await db.add('students', { id: 's_1', periodId: 'p_2026', alias: '익명 학생 A' });
            await db.add('students', { id: 's_2', periodId: 'p_2026', alias: '익명 학생 B' });
            await db.add('tasks', {
                id: 't_1', periodId: 'p_2026', title: '오늘의 임시 일정',
                deadline: this.getToday(), status: 'pending', category: '학급운영', checklist: []
            });
            periods = [defaultPeriod];
        }
        this.currentPeriodId = periods[0].id;
        await this.loadPeriodData();
    }

    async loadPeriodData() {
        const students = await db.getByIndex('students', 'periodId', this.currentPeriodId);
        this.ui.renderStudents(students, this.currentStudentId);

        if (window.resourceService && this.ui.renderResources) {
            const resources = await window.resourceService.getResources(this.currentPeriodId);
            this.ui.renderResources(resources);
        }

        const allTasks = await db.getByIndex('tasks', 'periodId', this.currentPeriodId);
        
        // 월 필터링
        const filteredTasks = this.selectedTaskMonth === 0
            ? allTasks
            : allTasks.filter(t => {
                const m = parseInt((t.deadline || '').split('-')[1]);
                return m === this.selectedTaskMonth;
              });
        
        if (this.ui.taskList) this.ui.renderTasksList(filteredTasks);

        // 탭 활성화 동기화
        document.querySelectorAll('.month-tab').forEach(btn => {
            const m = parseInt(btn.getAttribute('data-month'));
            btn.classList.toggle('active', m === this.selectedTaskMonth);
        });

        if (this.currentStudentId) {
            await this.selectStudent(this.currentStudentId);
        } else {
            this.ui.showStudentDetail(null, []);
        }
    }

    async selectStudent(studentId) {
        this.currentStudentId = studentId;
        const students = await db.getByIndex('students', 'periodId', this.currentPeriodId);
        this.ui.renderStudents(students, this.currentStudentId);

        const student = students.find(s => s.id === studentId);
        const records = await db.getByIndex('records', 'studentId', studentId);
        this.ui.showStudentDetail(student, records);
    }

    // ============================================================
    //  학생 이름 자동 생성 (A, B, ... Z, AA, AB, ...)
    // ============================================================
    generateStudentAlias(existingStudents) {
        const ALPHA = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';

        // 이미 사용된 접미어(A, B, ... AA, AB ...) 목록 추출
        const usedSuffixes = new Set(
            existingStudents
                .map(s => (s.alias || '').replace('익명 학생 ', '').trim())
        );

        // 무한 순열 생성기: A → Z → AA → AB → ... → ZZ → AAA ...
        const generateNext = (n) => {
            let result = '';
            n += 1; // 1-indexed
            while (n > 0) {
                n--;
                result = ALPHA[n % 26] + result;
                n = Math.floor(n / 26);
            }
            return result;
        };

        let index = 0;
        while (true) {
            const suffix = generateNext(index);
            if (!usedSuffixes.has(suffix)) return `익명 학생 ${suffix}`;
            index++;
        }
    }

    // ============================================================
    //  학생 추가
    // ============================================================
// ============================================================
//  학생 추가
// ============================================================
async addStudent() {
    // Use studentService to add a new student with current period
    const newStudent = await studentService.addStudent(this.currentPeriodId);
    // Auto-select and refresh UI
    await this.selectStudent(newStudent.id);
}

    // ============================================================
    //  이벤트 바인딩
    // ============================================================
    bindEvents() {
        // 학년도/학년 필터 (단순 UI 대응)
        const yearSelect = document.getElementById('yearSelect');
        const gradeSelect = document.getElementById('gradeSelect');
        const updatePeriod = () => {
            // 필요 시 yearSelect.value, gradeSelect.value를 사용해 데이터를 재로딩할 수 있습니다.
            // 현재 DB 로직상 p_2026 하나만 있으므로 이벤트만 연결해 둡니다.
            this.currentStudentId = null;
            this.loadPeriodData();
            this.loadTodos();
        };
        if (yearSelect) yearSelect.addEventListener('change', updatePeriod);
        if (gradeSelect) gradeSelect.addEventListener('change', updatePeriod);

        // 기록 저장
        document.getElementById('saveRecordBtn').addEventListener('click', async () => {
            if (!this.currentStudentId) return;
            const date     = document.getElementById('recordDate').value;
            const category = document.getElementById('recordCategory').value;
            const content  = document.getElementById('recordContent').value;
            const action   = document.getElementById('recordAction').value;
            if (!content) return alert('내용을 입력하세요.');
            await db.add('records', { studentId: this.currentStudentId, date, category, content, action });
            this.selectStudent(this.currentStudentId);
        });

        // ── 학생 추가 버튼 ──
        const addStudentBtn = document.getElementById('addStudentBtn');
        if (addStudentBtn) {
            addStudentBtn.addEventListener('click', async () => {
                const newStudent = await window.studentService.addStudent(this.currentPeriodId);
                await this.loadPeriodData();
                await this.selectStudent(newStudent.id);
                if (window.ui && window.ui.showSnackbar) {
                    window.ui.showSnackbar('학생이 추가되었습니다.');
                }
            });
        }

        // ── 학생 검색 ──
        const searchStudentInput = document.getElementById('searchStudentInput');
        if (searchStudentInput) {
            searchStudentInput.addEventListener('input', () => {
                if (this.currentPeriodData && this.currentPeriodData.students) {
                    window.ui.renderStudents(this.currentPeriodData.students, this.currentStudentId);
                }
            });
        }


        // Delete Student 버튼 바인딩
        const deleteStudentBtn = document.getElementById('deleteStudentBtn');
        if (deleteStudentBtn) {
            deleteStudentBtn.addEventListener('click', async () => {
                if (!this.currentStudentId) return alert('선택된 학생이 없습니다.');
                if (!confirm('학생을 삭제하시겠습니까?')) return;
                await studentService.deleteStudent(this.currentStudentId, true);
                this.currentStudentId = null;
                await this.loadPeriodData();
                this.ui.showStudentDetail(null, []);
            });
        }

        // ── 달력 이전/다음 버튼 ──
        document.getElementById('prevMonthBtn').addEventListener('click', () => this.changeMonth(-1));
        document.getElementById('nextMonthBtn').addEventListener('click', () => this.changeMonth(1));
        document.getElementById('todayBtn').addEventListener('click', () => this.goToToday());

        // ── 연도 드롭다운 ──
        document.getElementById('calYearSelect').addEventListener('change', () => {
            const year  = document.getElementById('calYearSelect').value;
            const month = document.getElementById('calMonthSelect').value;
            this.goToMonth(year, month);
        });

        // ── 월 드롭다운 ──
        document.getElementById('calMonthSelect').addEventListener('change', () => {
            const year  = document.getElementById('calYearSelect').value;
            const month = document.getElementById('calMonthSelect').value;
            this.goToMonth(year, month);
        });


        // ── 사이드바 접기 ──
        const collapseBtn = document.getElementById('collapseBtn');
        const sidebar     = document.getElementById('sidebar');
        if (collapseBtn && sidebar) {
            collapseBtn.addEventListener('click', () => {
                sidebar.classList.toggle('collapsed');
                collapseBtn.textContent = sidebar.classList.contains('collapsed') ? '> 펼치기' : '< 접기';
            });
        }

        // ── 새로고침 ──
        const refreshBtn = document.getElementById('refreshBtn');
        if (refreshBtn) {
            refreshBtn.addEventListener('click', () => {
                this.updateCalendarAndTodo();
            });
        }

        // ── 이번 달 일정 (타임라인) 항목 클릭 시 날짜 변경 ──
        const monthlyScheduleList = document.getElementById('monthlyScheduleList');
        if (monthlyScheduleList) {
            monthlyScheduleList.addEventListener('click', e => {
                const item = e.target.closest('.timeline-item');
                if (item) {
                    const date = item.getAttribute('data-date');
                    if (date) {
                        this.changeDate(date);
                    }
                }
            });
        }

        // ── 월별 탭 ──
        const monthTabs = document.getElementById('monthTabs');
        if (monthTabs) {
            monthTabs.addEventListener('click', e => {
                const btn = e.target.closest('.month-tab');
                if (!btn) return;
                this.selectedTaskMonth = parseInt(btn.getAttribute('data-month'));
                this.loadPeriodData();
            });
        }

        // ── 업무 추가 모달 ──
        const addTaskBtn     = document.getElementById('addTaskBtn');
        const taskModal      = document.getElementById('taskModal');
        const taskModalClose = document.getElementById('taskModalClose');
        const taskModalCancel = document.getElementById('taskModalCancel');
        const taskModalSave  = document.getElementById('taskModalSave');

        if (addTaskBtn && taskModal) {
            const openModal = () => {
                this.editingTaskId = null;
                const titleEl = document.getElementById('taskModalTitle');
                if (titleEl) titleEl.textContent = '수업 추가';
                document.getElementById('taskTitleInput').value    = '';
                // 선택된 월이 있으면 해당 월 1일로 pre-fill, 전체도 오늘로
                if (this.selectedTaskMonth > 0) {
                    const y = new Date().getFullYear();
                    const m = String(this.selectedTaskMonth).padStart(2, '0');
                    document.getElementById('taskDeadlineInput').value = `${y}-${m}-01`;
                } else {
                    document.getElementById('taskDeadlineInput').value = this.getToday();
                }
                document.getElementById('taskMemoInput').value     = '';
                taskModal.style.display = 'flex';
            };
            addTaskBtn.addEventListener('click', openModal);
            taskModalClose.addEventListener('click', () => taskModal.style.display = 'none');
            taskModalCancel.addEventListener('click', () => taskModal.style.display = 'none');
            taskModal.addEventListener('click', e => { if (e.target === taskModal) taskModal.style.display = 'none'; });

            taskModalSave.addEventListener('click', async () => {
                const title    = document.getElementById('taskTitleInput').value.trim();
                const deadline = document.getElementById('taskDeadlineInput').value;
                const category = document.getElementById('taskCategoryInput').value;
                const memo     = document.getElementById('taskMemoInput').value;
                if (!title) return alert('수업 제목을 입력하세요.');

                if (this.editingTaskId) {
                    // 수정 모드
                    const allTasks = await db.getByIndex('tasks', 'periodId', this.currentPeriodId);
                    const original = allTasks.find(t => t.id === this.editingTaskId);
                    if (original) {
                        await db.put('tasks', { ...original, title, deadline, category, memo });
                    }
                    this.editingTaskId = null;
                    const titleEl = document.getElementById('taskModalTitle');
                    if (titleEl) titleEl.textContent = '수업 추가';
                } else {
                    // 신규 추가 모드
                    await db.add('tasks', { periodId: this.currentPeriodId, title, deadline, category, memo, status: 'pending', checklist: [] });
                }

                taskModal.style.display = 'none';
                await this.loadPeriodData();
                this.loadTodos();
            });
        }

        // ── 일정 추가 모달 ──
        const addScheduleBtn = document.getElementById('addScheduleBtn');
        const scheduleModal = document.getElementById('scheduleModal');
        const scheduleModalClose = document.getElementById('scheduleModalClose');
        const scheduleModalCancel = document.getElementById('scheduleModalCancel');
        const scheduleModalSave = document.getElementById('scheduleModalSave');

        if (addScheduleBtn && scheduleModal) {
            const openScheduleModal = () => {
                this.editingScheduleId = null;
                document.getElementById('scheduleModalTitle').textContent = '일정 추가';
                document.getElementById('scheduleTitleInput').value = '';
                document.getElementById('scheduleCategoryInput').value = '학사일정';
                document.getElementById('scheduleStartDateInput').value = this.selectedDate || this.getToday();
                document.getElementById('scheduleEndDateInput').value = this.selectedDate || this.getToday();
                document.getElementById('scheduleAllDayInput').checked = true;
                document.getElementById('scheduleStartTimeInput').value = '';
                document.getElementById('scheduleEndTimeInput').value = '';
                document.getElementById('scheduleMemoInput').value = '';
                scheduleModal.style.display = 'flex';
            };
            addScheduleBtn.addEventListener('click', openScheduleModal);
            scheduleModalClose.addEventListener('click', () => scheduleModal.style.display = 'none');
            scheduleModalCancel.addEventListener('click', () => scheduleModal.style.display = 'none');
            scheduleModal.addEventListener('click', e => { if (e.target === scheduleModal) scheduleModal.style.display = 'none'; });

            scheduleModalSave.addEventListener('click', async () => {
                const title = document.getElementById('scheduleTitleInput').value.trim();
                const category = document.getElementById('scheduleCategoryInput').value;
                const startDate = document.getElementById('scheduleStartDateInput').value;
                const endDate = document.getElementById('scheduleEndDateInput').value;
                const isAllDay = document.getElementById('scheduleAllDayInput').checked;
                const startTime = document.getElementById('scheduleStartTimeInput').value;
                const endTime = document.getElementById('scheduleEndTimeInput').value;
                const memo = document.getElementById('scheduleMemoInput').value;

                if (!title) return alert('일정 제목을 입력하세요.');
                if (!startDate) return alert('시작일을 입력하세요.');

                const data = {
                    periodId: this.currentPeriodId,
                    title, category, startDate, endDate, isAllDay, startTime, endTime, memo
                };

                if (this.editingScheduleId) {
                    await window.scheduleService.updateSchedule(this.editingScheduleId, data);
                    this.editingScheduleId = null;
                } else {
                    await window.scheduleService.addSchedule(data);
                }

                scheduleModal.style.display = 'none';
                await this.updateCalendarAndTodo();
            });
        }

        // ── D-Day 추가 ──
        const addDdayBtn = document.getElementById('addDdayBtn');
        if (addDdayBtn) {
            addDdayBtn.addEventListener('click', () => {
                const name = prompt('D-Day 이름을 입력하세요 (예: 종업식)');
                if (!name) return;
                const date = prompt('날짜를 입력하세요 (YYYY-MM-DD)');
                if (!date || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return alert('날짜 형식이 올바르지 않습니다.');
                this.addDday(name.trim(), date);
            });
        }

        // ── 자료 추가 모달 ──
        const addResourceBtn = document.getElementById('addResourceBtn');
        const resourceModal = document.getElementById('resourceModal');
        const resourceModalClose = document.getElementById('resourceModalClose');
        const resourceModalCancel = document.getElementById('resourceModalCancel');
        const resourceModalSave = document.getElementById('resourceModalSave');

        if (addResourceBtn && resourceModal) {
            addResourceBtn.addEventListener('click', () => {
                // 필드 초기화
                document.getElementById('resourceTitleInput').value = '';
                document.getElementById('resourceDateInput').value = this.getToday();
                document.getElementById('resourceTypeInput').value = '';
                document.getElementById('resourceLinkInput').value = '';
                document.getElementById('resourceDescInput').value = '';
                resourceModal.style.display = 'flex';
            });
            
            const closeResourceModal = () => resourceModal.style.display = 'none';
            resourceModalClose.addEventListener('click', closeResourceModal);
            resourceModalCancel.addEventListener('click', closeResourceModal);
            resourceModal.addEventListener('click', e => { if (e.target === resourceModal) closeResourceModal(); });

            resourceModalSave.addEventListener('click', async () => {
                const title = document.getElementById('resourceTitleInput').value.trim();
                const date = document.getElementById('resourceDateInput').value;
                const type = document.getElementById('resourceTypeInput').value;
                const link = document.getElementById('resourceLinkInput').value.trim();
                const desc = document.getElementById('resourceDescInput').value.trim();

                if (!title || !date || !type) {
                    if (window.ui && window.ui.showSnackbar) {
                        window.ui.showSnackbar('자료 저장에 실패했습니다.');
                    }
                    return;
                }

                if (window.resourceService) {
                    try {
                        await window.resourceService.addResource({
                            periodId: this.currentPeriodId,
                            title, date, type, link, description: desc
                        });
                        if (window.ui && window.ui.showSnackbar) {
                            window.ui.showSnackbar('자료가 저장되었습니다.');
                        }
                        closeResourceModal();
                        await this.loadPeriodData();
                    } catch (e) {
                        if (window.ui && window.ui.showSnackbar) {
                            window.ui.showSnackbar('자료 저장에 실패했습니다.');
                        }
                    }
                }
            });
        }

        // ── 이번 달 일정 추가 ──
        const addMonthlyScheduleBtn = document.getElementById('addMonthlyScheduleBtn');
        if (addMonthlyScheduleBtn) {
            addMonthlyScheduleBtn.addEventListener('click', async () => {
                const date = prompt(`일정을 추가할 날짜를 입력하세요 (YYYY-MM-DD)`, this.selectedDate || this.getToday());
                if (!date || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return alert('날짜 형식이 올바르지 않습니다.');
                const title = prompt(`[${date}] 일정을 입력하세요`);
                if (!title) return;
                
                if (window.scheduleService) {
                    await window.scheduleService.addSchedule({
                        periodId: this.currentPeriodId,
                        title: title.trim(),
                        category: '학사일정',
                        startDate: date,
                        endDate: date,
                        isAllDay: true
                    });
                } else {
                    await db.add('tasks', { periodId: this.currentPeriodId, title: title.trim(), deadline: date, category: '학사일정', type: 'schedule', status: 'pending', checklist: [] });
                }
                this.updateCalendarAndTodo();
            });
        }

        // ── 오늘 일정 빠른 추가 ──
        const addTodayScheduleBtn = document.getElementById('addTodayScheduleBtn');
        if (addTodayScheduleBtn) {
            addTodayScheduleBtn.addEventListener('click', async () => {
                const title = prompt(`[${this.selectedDate}] 오늘의 일정을 입력하세요`);
                if (!title) return;
                
                if (window.scheduleService) {
                    await window.scheduleService.addSchedule({
                        periodId: this.currentPeriodId,
                        title: title.trim(),
                        category: '학사일정',
                        startDate: this.selectedDate,
                        endDate: this.selectedDate,
                        isAllDay: true
                    });
                } else {
                    await db.add('tasks', { periodId: this.currentPeriodId, title: title.trim(), deadline: this.selectedDate, category: '일정', type: 'schedule', status: 'pending', checklist: [] });
                }
                
                this.updateCalendarAndTodo();
            });
        }

        // ── To Do List 빠른 추가 ──
        const addTodayTaskBtn = document.getElementById('addTodayTaskBtn');
        if (addTodayTaskBtn) {
            addTodayTaskBtn.addEventListener('click', async () => {
                const title = prompt(`[${this.selectedDate}] 할 일을 입력하세요`);
                if (!title) return;
                await db.add('tasks', { periodId: this.currentPeriodId, title: title.trim(), deadline: this.selectedDate, category: '기타', type: 'todo', status: 'pending', checklist: [] });
                this.loadTodos();
            });
        }

    }
}

// ── 앱 시작 ──
window.app = new App();
document.addEventListener('DOMContentLoaded', () => {
    window.app.init();
});
