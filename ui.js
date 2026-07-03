class UIManager {
    constructor() {
        // Nav items
        this.navItems = document.querySelectorAll('.nav-item');
        this.views = document.querySelectorAll('.view');

        // Dashboard Widgets
        this.dashboardTaskList = document.getElementById('dashboardTaskList');
        this.dashboardScheduleList = document.getElementById('dashboardScheduleList');

        // Calendar Elements
        this.calendarGrid = document.getElementById('calendarGrid');

        // Class View Elements
        this.studentList = document.getElementById('studentList');
        this.currentStudentName = document.getElementById('currentStudentName');
        this.recordInputArea = document.getElementById('recordInputArea');
        this.recordTimeline = document.getElementById('recordTimeline');

        // Task View Elements
        this.taskList = document.getElementById('taskList');

        this.bindEvents();
    }

    bindEvents() {
        // View Routing
        this.navItems.forEach(item => {
            item.addEventListener('click', e => {
                e.preventDefault();
                const viewId = item.getAttribute('data-view');
                if (viewId) this.switchView(viewId, item);
            });
        });

        // 개인정보 확인 체크박스
        const privacyConfirm = document.getElementById('privacyConfirm');
        const saveRecordBtn  = document.getElementById('saveRecordBtn');
        if (privacyConfirm && saveRecordBtn) {
            privacyConfirm.addEventListener('change', e => {
                saveRecordBtn.disabled = !e.target.checked;
            });
        }
    }

    switchView(viewId, activeNavItem) {
        this.navItems.forEach(nav => nav.classList.remove('active'));
        activeNavItem.classList.add('active');
        this.views.forEach(view => {
            if (view.id === `view-${viewId}`) {
                view.classList.add('active');
                view.style.display = '';
            } else {
                view.classList.remove('active');
                view.style.display = 'none';
            }
        });
    }

    // ───────────────────────────────────────────────
    // 공휴일 렌더링 헬퍼 함수
    // ───────────────────────────────────────────────

    getHolidayStyle() {
        // 공휴일 셀 전용 스타일 클래스 (최소한의 스타일 추가)
        return {
            badge: 'cal-holiday',
            dateText: 'text-red'
        };
    }

    renderHoliday(dayHolidays) {
        // 공휴일 명칭 HTML 문자열 생성 (네이버 스타일: 작은 빨간 글씨)
        const style = this.getHolidayStyle();
        return dayHolidays
            .map(n => `<span class="${style.badge}" title="${n}">${n}</span>`)
            .join('');
    }

    mergeHolidayToCalendar(cellDateStr, dayOfWeek, dayHolidays, daySchedules, isSelected, i) {
        // 셀 클래스
        let cellClass = 'cal-cell';
        if (isSelected) cellClass += ' selected';
        
        // 공휴일이 있는 경우 전용 클래스 (텍스트 등 제어용)
        if (dayHolidays.length > 0) {
            cellClass += ' is-holiday';
        }

        // 텍스트 색상 (일=빨강, 토=파랑, 공휴일=빨강)
        const style = this.getHolidayStyle();
        let dateClass = 'cal-date';
        if (dayOfWeek === 0 || dayHolidays.length > 0) dateClass += ` ${style.dateText}`;
        else if (dayOfWeek === 6) dateClass += ' text-blue';

        // 공휴일 뱃지 HTML 생성
        const holidayBadges = this.renderHoliday(dayHolidays);

        // 일정 텍스트 HTML 생성
        let scheduleTexts = '';
        if (daySchedules.length > 0) {
            const displayLimit = 2;
            const toShow = daySchedules.slice(0, displayLimit);
            scheduleTexts = toShow.map(s => {
                let colorClass = 'cat-lightgray';
                if (window.scheduleService) colorClass = window.scheduleService.getColorClass(s.category);
                return `<span class="cal-schedule-text ${colorClass}" title="${s.title}" style="color:white; border:none; padding:2px 4px; margin-bottom:1px; border-radius:3px;">${s.title}</span>`;
            }).join('');

            if (daySchedules.length > displayLimit) {
                const moreCount = daySchedules.length - displayLimit;
                scheduleTexts += `<span class="cal-more-badge">+${moreCount}</span>`;
            }
        }

        return `
            <div class="${cellClass}" data-date="${cellDateStr}">
                <span class="${dateClass}">${i}</span>
                ${holidayBadges}
                <div class="cal-schedules-wrap">${scheduleTexts}</div>
            </div>
        `;
    }

    // ───────────────────────────────────────────────
    // 달력 렌더링
    // ───────────────────────────────────────────────
    
    /**
     * @param {string} currentMonthStr  - "YYYY-MM-DD" (항상 1일)
     * @param {string} selectedDateStr  - "YYYY-MM-DD" (선택된 날짜)
     * @param {Array}  holidays         - [{ date: "YYYY-MM-DD", name: "공휴일명" }]
     * @param {Array}  schedules        - [{ deadline: "YYYY-MM-DD", title: "일정명" }]
     */
    renderCalendar(currentMonthStr, selectedDateStr, holidays = [], schedules = []) {
        if (!this.calendarGrid) return;

        const date  = new Date(currentMonthStr + 'T00:00:00');
        const year  = date.getFullYear();
        const month = date.getMonth(); // 0-indexed

        // 공휴일 맵 { "YYYY-MM-DD": ["이름1", "이름2"] }
        const holidayMap = {};
        holidays.forEach(h => {
            if (!holidayMap[h.date]) holidayMap[h.date] = [];
            holidayMap[h.date].push(h.name);
        });

        const scheduleMap = {};
        schedules.forEach(s => {
            if (!scheduleMap[s.deadline]) scheduleMap[s.deadline] = [];
            scheduleMap[s.deadline].push(s);
        });

        // 연도/월 select 동기화
        const yearSel  = document.getElementById('calYearSelect');
        const monthSel = document.getElementById('calMonthSelect');
        if (yearSel)  yearSel.value  = year;
        if (monthSel) monthSel.value = month + 1;

        // 이번 달 공휴일 → 월간 일정 위젯도 업데이트
        this.renderMonthlySchedule(year, month + 1, holidays, schedules);

        // ── 날짜 계산 ──
        const firstDay      = new Date(year, month, 1).getDay();   // 0=일
        const daysInMonth   = new Date(year, month + 1, 0).getDate();
        const prevMonthDays = new Date(year, month, 0).getDate();

        // ── HTML 생성 ──
        let html = `
            <div class="cal-header text-red">일</div>
            <div class="cal-header">월</div>
            <div class="cal-header">화</div>
            <div class="cal-header">수</div>
            <div class="cal-header">목</div>
            <div class="cal-header">금</div>
            <div class="cal-header text-blue">토</div>
        `;

        // 이전 달 빈 셀
        for (let i = firstDay - 1; i >= 0; i--) {
            html += `<div class="cal-cell empty"><span class="cal-date">${prevMonthDays - i}</span></div>`;
        }

        // 이번 달 셀
        for (let i = 1; i <= daysInMonth; i++) {
            const cellDateStr = `${year}-${String(month + 1).padStart(2, '0')}-${String(i).padStart(2, '0')}`;
            const dayOfWeek   = new Date(year, month, i).getDay();
            const dayHolidays = holidayMap[cellDateStr] || [];
            const daySchedules = scheduleMap[cellDateStr] || [];

            const isSelected = (cellDateStr === selectedDateStr);

            // 함수 분리된 로직 호출하여 셀 병합
            html += this.mergeHolidayToCalendar(cellDateStr, dayOfWeek, dayHolidays, daySchedules, isSelected, i);
        }

        // 다음 달 빈 셀 (6줄 고정)
        const totalCells    = firstDay + daysInMonth;
        const remainingCells = 42 - totalCells;
        for (let i = 1; i <= remainingCells; i++) {
            html += `<div class="cal-cell empty"><span class="cal-date">${i}</span></div>`;
        }

        this.calendarGrid.innerHTML = html;

        // 클릭 이벤트 (이벤트 위임)
        this.calendarGrid.addEventListener('click', e => {
            const cell = e.target.closest('.cal-cell:not(.empty)');
            if (!cell) return;
            const dateStr = cell.getAttribute('data-date');
            if (dateStr && window.app) window.app.changeDate(dateStr);
        }, { once: true });
    }

    // ───────────────────────────────────────────────
    // 월간 학사일정 위젯
    // ───────────────────────────────────────────────
    renderMonthlySchedule(year, month, holidays, schedules = []) {
        const list  = document.getElementById('monthlyScheduleList');
        const label = document.getElementById('monthlyScheduleLabel');
        if (!list) return;

        if (label) label.textContent = `${year}년 ${month}월`;

        const prefix = `${year}-${String(month).padStart(2, '0')}`;
        const monthHolidays = holidays.filter(h => h.date.startsWith(prefix)).map(h => ({ ...h, isHoliday: true }));
        const monthSchedules = schedules.filter(s => (s.deadline || s.startDate).startsWith(prefix)).map(s => ({ date: (s.deadline || s.startDate), name: s.title, isHoliday: false, category: s.category }));
        
        let allEvents = [...monthHolidays, ...monthSchedules];
        allEvents.sort((a, b) => a.date.localeCompare(b.date));

        if (allEvents.length === 0) {
            list.innerHTML = '<li class="empty-item">일정이 없습니다.</li>';
            return;
        }

        const displayEvents = allEvents.slice(0, 5);
        const remainingCount = allEvents.length - 5;

        list.innerHTML = displayEvents.map(ev => {
            const d   = new Date(ev.date + 'T00:00:00');
            const day = String(d.getMonth() + 1) + '/' + String(d.getDate()).padStart(2, '0');
            const eventClass = ev.isHoliday ? 'holiday-event' : 'schedule-event';
            
            let eventDot = '';
            if (ev.isHoliday) {
                eventDot = `<span style="display:inline-block;width:10px;height:10px;border-radius:50%;margin-right:8px;" class="cat-red"></span>`;
            } else if (ev.category) {
                const colorClass = window.scheduleService ? window.scheduleService.getColorClass(ev.category) : 'cat-lightgray';
                eventDot = `<span style="display:inline-block;width:10px;height:10px;border-radius:50%;margin-right:8px;" class="${colorClass}"></span>`;
            } else {
                eventDot = `<span style="display:inline-block;width:10px;height:10px;border-radius:50%;margin-right:8px;" class="cat-lightgray"></span>`;
            }

            return `<li class="timeline-item" data-date="${ev.date}">
                <span class="ms-event ${eventClass}" style="display:flex;align-items:center;width:100%;font-weight:500;">
                    ${eventDot} ${day} ${ev.name}
                </span>
            </li>`;
        }).join('');

        if (remainingCount > 0) {
            list.innerHTML += `<li style="justify-content:center;color:#64748b;font-size:0.8rem;padding-top:0.5rem;border:none;">+${remainingCount}개의 일정</li>`;
        }
    }

    // ───────────────────────────────────────────────
    // 오늘의 일정 렌더링
    // ───────────────────────────────────────────────
    renderTodo(tasks, selectedDateStr) {
        if (!this.dashboardTaskList || !this.dashboardScheduleList) return;
        this.dashboardTaskList.innerHTML = '';
        this.dashboardScheduleList.innerHTML = '';

        const d = new Date(selectedDateStr + 'T00:00:00');
        const displayDate = `${d.getFullYear()}년 ${d.getMonth() + 1}월 ${d.getDate()}일`;

        const selectedDateScheduleTitle = document.getElementById('selectedDateScheduleTitle');
        if (selectedDateScheduleTitle) {
            selectedDateScheduleTitle.textContent = `${d.getMonth() + 1}/${d.getDate()} 일정`;
        }

        const headerDate2 = document.createElement('div');
        headerDate2.className = 'todo-date-label';
        headerDate2.textContent = displayDate;
        this.dashboardTaskList.appendChild(headerDate2);

        const allSchedules = tasks.filter(t => t.type === 'schedule' || t.type === 'calendar_schedule');
        const todos = tasks.filter(t => t.type !== 'schedule' && t.type !== 'calendar_schedule');

        if (allSchedules.length === 0) {
            this.dashboardScheduleList.innerHTML += `<div class="empty-item" style="text-align:center;">일정이 없습니다.</div>`;
        } else {
            allSchedules.forEach(t => {
                const div = document.createElement('div');
                div.className = 'task-item-mini';
                let eventDot = '';
                if (t.type === 'calendar_schedule' && t.category) {
                    const colorClass = window.scheduleService ? window.scheduleService.getColorClass(t.category) : 'cat-lightgray';
                    eventDot = `<span style="display:inline-block;width:8px;height:8px;border-radius:50%;margin-right:6px;" class="${colorClass}"></span>`;
                }
                const timeText = t.startTime ? `<span style="font-size:0.7rem;color:#94a3b8;margin-left:6px;">${t.startTime}</span>` : '';
                div.innerHTML = `<span style="display:flex;align-items:center;">${eventDot}${t.title}${timeText}</span><button class="btn-delete-task" data-id="${t.id}" style="border:none; background:#f1f5f9; color:#94a3b8; padding:2px 6px; border-radius:4px; cursor:pointer; font-size:0.75rem;">삭제</button>`;
                this.dashboardScheduleList.appendChild(div);
            });
        }

        if (todos.length === 0) {
            this.dashboardTaskList.innerHTML += `<div class="empty-item" style="text-align:center;">할 일이 없습니다.</div>`;
        } else {
            todos.forEach(t => {
                const div = document.createElement('div');
                div.className = 'task-item-mini';
                div.innerHTML = `<span>${t.title}</span><button class="btn-delete-task" data-id="${t.id}" style="border:none; background:#f1f5f9; color:#94a3b8; padding:2px 6px; border-radius:4px; cursor:pointer; font-size:0.75rem;">삭제</button>`;
                this.dashboardTaskList.appendChild(div);
            });
        }
        
        // 삭제 이벤트 델리게이션
        const handleDeleteClick = (e) => {
            if (e.target.classList.contains('btn-delete-task')) {
                const id = e.target.getAttribute('data-id');
                if (window.app && window.app.deleteTask) {
                    window.app.deleteTask(id);
                }
            }
        };
        
        // 기존 리스너 방지를 위해 덮어쓰거나 한 번만 등록해야 함.
        // innerHTML=''를 통해 하위 요소는 재생성되므로 상위 컨테이너에 리스너를 달되 중복 방지
        this.dashboardScheduleList.onclick = handleDeleteClick;
        this.dashboardTaskList.onclick = handleDeleteClick;
    }

    // ───────────────────────────────────────────────
    // D-Day 목록
    // ───────────────────────────────────────────────
    renderDdayList(ddayList) {
        const container = document.getElementById('ddayListContainer');
        if (!container) return;

        const ddayLabelEl = document.querySelector('.dday-label');
        const ddayValueEl = document.getElementById('ddayValue');

        if (!ddayList || ddayList.length === 0) {
            container.innerHTML = '<div class="empty-state">D-Day를 추가해주세요</div>';
            if (ddayLabelEl) ddayLabelEl.textContent = 'D-Day';
            if (ddayValueEl) ddayValueEl.textContent = '-';
            return;
        }

        const today = new Date();
        today.setHours(0, 0, 0, 0);

        let closestDday = null;
        let minDiff = Infinity;
        let maxPastDiff = -Infinity;
        let closestPastDday = null;

        container.innerHTML = ddayList.map(d => {
            const target = new Date(d.date + 'T00:00:00');
            const diff   = Math.round((target - today) / 86400000);
            let diffText;
            if (diff > 0)      diffText = `D-${diff}`;
            else if (diff < 0) diffText = `D+${Math.abs(diff)}`;
            else               diffText = 'D-Day!';

            if (diff >= 0 && diff < minDiff) {
                minDiff = diff;
                closestDday = { name: d.name, diffText };
            } else if (diff < 0 && diff > maxPastDiff) {
                maxPastDiff = diff;
                closestPastDday = { name: d.name, diffText };
            }

            return `<div class="dday-item">
                <span class="dday-item-name">${d.name}</span>
                <span class="dday-item-diff ${diff <= 0 ? 'passed' : ''}">${diffText}</span>
                <button class="dday-del-btn" data-id="${d.id}" title="삭제">×</button>
            </div>`;
        }).join('');

        const targetDday = closestDday || closestPastDday;
        if (targetDday) {
            if (ddayLabelEl) ddayLabelEl.textContent = targetDday.name;
            if (ddayValueEl) ddayValueEl.textContent = targetDday.diffText;
        }

        // 삭제 버튼
        container.querySelectorAll('.dday-del-btn').forEach(btn => {
            btn.addEventListener('click', e => {
                const id = e.currentTarget.getAttribute('data-id');
                if (window.app) window.app.deleteDday(id);
            });
        });
    }

    // ───────────────────────────────────────────────
    // 기존: 기간, 학생, 기록, 업무 목록
    // ───────────────────────────────────────────────

    renderStudents(students, activeStudentId) {
        this.studentList.innerHTML = '';
        const searchInput = document.getElementById('searchStudentInput');
        const query = searchInput ? searchInput.value.toLowerCase().trim() : '';
        const filteredStudents = query ? students.filter(s => s.alias.toLowerCase().includes(query)) : students;

        if (filteredStudents.length === 0) {
            this.studentList.innerHTML = '<div style="padding:1rem;color:var(--text-muted);text-align:center;">학생이 없습니다.</div>';
            return;
        }
        filteredStudents.forEach(s => {
            const div = document.createElement('div');
            div.className = `nav-item ${s.id === activeStudentId ? 'active' : ''}`;
            div.style.cursor = 'pointer';
            div.textContent = s.alias;
            div.onclick = () => window.app.selectStudent(s.id);
            this.studentList.appendChild(div);
        });
    }

    showSnackbar(message) {
        let snackbar = document.getElementById('snackbar');
        if (!snackbar) {
            snackbar = document.createElement('div');
            snackbar.id = 'snackbar';
            snackbar.className = 'snackbar';
            document.body.appendChild(snackbar);
        }
        snackbar.textContent = message;
        snackbar.classList.add('show');
        setTimeout(() => {
            snackbar.classList.remove('show');
        }, 3000);
    }

    showStudentDetail(student, records) {
        if (!student) {
            this.currentStudentName.textContent = '학생을 선택하세요';
            this.recordInputArea.style.display = 'none';
            this.recordTimeline.innerHTML = '';
            return;
        }
        this.currentStudentName.textContent = student.alias;
        this.recordInputArea.style.display = 'block';
        document.getElementById('privacyConfirm').checked = false;
        document.getElementById('saveRecordBtn').disabled = true;
        document.getElementById('recordDate').value = new Date().toISOString().split('T')[0];
        document.getElementById('recordContent').value = '';
        document.getElementById('recordAction').value = '';
        this.renderRecords(records);
    }

    renderRecords(records) {
        this.recordTimeline.innerHTML = '';
        if (records.length === 0) {
            this.recordTimeline.innerHTML = '<div style="text-align:center;color:var(--text-muted);">기록이 없습니다.</div>';
            return;
        }
        records.sort((a, b) => new Date(b.date) - new Date(a.date)).forEach(r => {
            const div = document.createElement('div');
            div.className = 'record-card';
            div.innerHTML = `
                <div style="display:flex;justify-content:space-between;margin-bottom:.5rem;font-size:.85rem;color:var(--text-muted);">
                    <span>${r.date}</span>
                    <span style="background:var(--border);padding:.1rem .4rem;border-radius:4px;">${r.category}</span>
                </div>
                <div style="white-space:pre-wrap;font-size:.95rem;">${r.content}</div>
                ${r.action ? `<div style="margin-top:.75rem;padding-top:.5rem;border-top:1px solid var(--border);font-size:.85rem;color:var(--text-muted);">조치: ${r.action}</div>` : ''}
            `;
            this.recordTimeline.appendChild(div);
        });
    }

    // URL 텍스트를 클릭 가능한 링크로 변환
    linkifyText(text) {
        if (!text) return '';
        const urlRegex = /(https?:\/\/[^\s<>"']+)/gi;
        return text
            .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')  // XSS 방지
            .replace(urlRegex, url => `<a href="${url}" target="_blank" rel="noopener noreferrer" class="task-link" onclick="event.stopPropagation()">${url}</a>`);
    }

    renderTasksList(tasks) {
        if (!this.taskList) return;
        this.taskList.innerHTML = '';

        if (tasks.length === 0) {
            this.taskList.innerHTML = '<div class="empty-state" style="padding:3rem;">등록된 업무가 없습니다.</div>';
            return;
        }

        tasks.forEach(t => {
            const div = document.createElement('div');
            div.className = 'task-card';
            const memoHtml = t.memo
                ? `<br><span class="task-card-memo">${this.linkifyText(t.memo)}</span>`
                : '';
            div.innerHTML = `
                <div class="task-card-body">
                    <h4 class="task-card-title">${t.title}</h4>
                    <p class="task-card-meta">마감일: ${t.deadline}${t.category ? ' · ' + t.category : ''}${memoHtml}</p>
                </div>
                <div class="task-card-actions">
                    <button class="btn-task-edit" data-id="${t.id}">✏️ 수정</button>
                    <button class="btn-task-delete" data-id="${t.id}">🗑️ 삭제</button>
                </div>
            `;
            this.taskList.appendChild(div);
        });

        // 이벤트 위임 (링크 클릭은 여기서 변환되므로 제외)
        this.taskList.onclick = (e) => {
            if (e.target.classList.contains('task-link')) return; // 링크는 기본 동작 허용
            const editBtn   = e.target.closest('.btn-task-edit');
            const deleteBtn = e.target.closest('.btn-task-delete');
            if (editBtn   && window.app) window.app.editTask(editBtn.getAttribute('data-id'), tasks);
            if (deleteBtn && window.app) window.app.deleteTaskFromBoard(deleteBtn.getAttribute('data-id'));
        };
    }

    renderCalendarSchedulesPage(schedules) {
        const list = document.getElementById('calendarScheduleList');
        if (!list) return;

        list.innerHTML = '';
        if (schedules.length === 0) {
            list.innerHTML = '<div class="empty-state" style="padding:3rem;">등록된 일정이 없습니다.</div>';
            return;
        }

        schedules.forEach(s => {
            const div = document.createElement('div');
            div.className = 'task-card';
            
            const colorClass = window.scheduleService ? window.scheduleService.getColorClass(s.category) : 'cat-lightgray';
            const dot = `<span style="display:inline-block;width:10px;height:10px;border-radius:50%;margin-right:8px;" class="${colorClass}"></span>`;
            
            let timeInfo = s.isAllDay ? '종일' : (s.startTime ? `${s.startTime} ~ ${s.endTime || ''}` : '');
            let dateInfo = s.startDate;
            if (s.endDate && s.startDate !== s.endDate) dateInfo += ` ~ ${s.endDate}`;
            
            const memoHtml = s.memo ? `<br><span class="task-card-memo" style="margin-left:18px;">${this.linkifyText(s.memo)}</span>` : '';
            
            div.innerHTML = `
                <div class="task-card-body">
                    <h4 class="task-card-title" style="display:flex;align-items:center;">${dot}${s.title}</h4>
                    <p class="task-card-meta" style="margin-left:18px;">${dateInfo} ${timeInfo ? ' · ' + timeInfo : ''}</p>
                    ${memoHtml}
                </div>
                <div class="task-card-actions">
                    <button class="btn-schedule-edit" data-id="${s.id}" style="font-size:.78rem; padding:.3rem .7rem; border-radius:6px; border:1px solid #3b82f6; color:#3b82f6; background:white; cursor:pointer; transition:all .1s;">✏️ 수정</button>
                    <button class="btn-schedule-delete" data-id="${s.id}" style="font-size:.78rem; padding:.3rem .7rem; border-radius:6px; border:1px solid #ef4444; color:#ef4444; background:white; cursor:pointer; transition:all .1s;">🗑️ 삭제</button>
                </div>
            `;
            list.appendChild(div);
        });
        
        list.onclick = (e) => {
            if (e.target.classList.contains('task-link')) return;
            const editBtn = e.target.closest('.btn-schedule-edit');
            const deleteBtn = e.target.closest('.btn-schedule-delete');
            if (editBtn && window.app) window.app.editSchedule(editBtn.getAttribute('data-id'), schedules);
            if (deleteBtn && window.app) window.app.deleteSchedule(deleteBtn.getAttribute('data-id'));
        };
    }

    renderResources(resources) {
        const list = document.getElementById('resourceList');
        if (!list) return;
        list.innerHTML = '';
        if (resources.length === 0) {
            list.innerHTML = '<div class="empty-state" style="padding:3rem;">등록된 자료가 없습니다.</div>';
            return;
        }

        resources.forEach(r => {
            const div = document.createElement('div');
            div.className = 'task-card';

            const linkHtml = r.link ? `<div style="margin-top:8px; font-size:0.9rem;"><a href="${r.link}" target="_blank" style="color:var(--primary); text-decoration:none;">🔗 링크 열기</a></div>` : '';
            const descHtml = r.description ? `<div style="margin-top:8px; font-size:0.9rem; color:var(--text-muted);">${r.description}</div>` : '';

            div.innerHTML = `
                <div class="task-card-body">
                    <h4 class="task-card-title">${r.title}</h4>
                    <p class="task-card-meta">등록일 : ${r.date} · ${r.type}</p>
                    ${descHtml}
                    ${linkHtml}
                </div>
            `;
            list.appendChild(div);
        });
    }
}
