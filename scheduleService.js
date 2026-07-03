/**
 * Teacher Archive - Schedule Service
 * 일정(Calendar) 관련 CRUD 로직 처리
 */
class ScheduleService {
    constructor(db) {
        this.db = db;
        this.storeName = 'tasks'; // 기존 tasks 스토어 재사용 (type으로 구분)
        
        // 색상 규칙 매핑 (UI 클래스에서 사용)
        this.categoryColors = {
            '학사일정': 'blue',
            '학급행사': 'green',
            '학교행사': 'yellow',
            '회의': 'orange',
            '상담': 'red',
            '연수': 'purple',
            '개인일정': 'gray',
            '기타': 'lightgray'
        };
    }

    /**
     * 특정 기간(periodId)의 전체 캘린더 일정을 조회
     * @param {string} periodId 
     * @returns {Promise<Array>} 날짜순 정렬된 일정 목록
     */
    async getSchedules(periodId) {
        const allTasks = await this.db.getByIndex(this.storeName, 'periodId', periodId);
        // type이 'calendar_schedule'인 것만 필터링 (기존 'schedule'과 구분)
        const schedules = allTasks.filter(t => t.type === 'calendar_schedule');
        
        // 시작일(startDate) 기준 오름차순 정렬
        return schedules.sort((a, b) => {
            const dateA = a.startDate || a.deadline; // 하위호환
            const dateB = b.startDate || b.deadline;
            return dateA.localeCompare(dateB);
        });
    }

    /**
     * 특정 월의 일정 조회 (dashboard 용)
     */
    async getSchedulesByMonth(periodId, year, month) {
        const schedules = await this.getSchedules(periodId);
        const prefix = `${year}-${String(month).padStart(2, '0')}`;
        
        return schedules.filter(s => {
            const date = s.startDate || s.deadline;
            return date && date.startsWith(prefix);
        });
    }

    /**
     * 특정 일자의 일정 조회 (dashboard today 용)
     */
    async getSchedulesByDate(periodId, dateStr) {
        const schedules = await this.getSchedules(periodId);
        return schedules.filter(s => {
            const date = s.startDate || s.deadline;
            return date === dateStr;
        });
    }

    /**
     * 일정 추가
     * @param {Object} data 
     * @returns {Promise<Object>} 저장된 일정
     */
    async addSchedule(data) {
        const schedule = {
            ...data,
            type: 'calendar_schedule', // 명시적 타입 지정
            deadline: data.startDate, // 기존 UI 호환성을 위한 필드(선택적)
            status: 'pending',
            createdAt: new Date().toISOString()
        };
        return await this.db.add(this.storeName, schedule);
    }

    /**
     * 일정 수정
     * @param {string} id 
     * @param {Object} data 
     * @returns {Promise<Object>}
     */
    async updateSchedule(id, data) {
        const allTasks = await this.db.getAll(this.storeName);
        const original = allTasks.find(t => t.id === id);
        
        if (!original) throw new Error("일정을 찾을 수 없습니다.");
        
        const updated = {
            ...original,
            ...data,
            deadline: data.startDate || original.startDate,
            updatedAt: new Date().toISOString()
        };
        
        return await this.db.put(this.storeName, updated);
    }

    /**
     * 일정 삭제
     * @param {string} id 
     * @returns {Promise<void>}
     */
    async deleteSchedule(id) {
        return await this.db.delete(this.storeName, id);
    }

    /**
     * 일정 카테고리에 따른 색상 클래스명 반환
     */
    getColorClass(category) {
        const color = this.categoryColors[category] || 'lightgray';
        return `cat-${color}`;
    }
}

// 싱글톤 인스턴스로 전역에서 접근할 수 있게 설정
if (typeof window !== 'undefined') {
    // db 인스턴스는 index.html에서 이 파일 이전에 로드되어야 함.
    // main.js의 init 단계에서 주입해 줄 수도 있지만, 일단 바로 선언
    // db가 나중에 초기화되더라도 참조는 가능
    window.scheduleService = new ScheduleService(window.db || db);
}
