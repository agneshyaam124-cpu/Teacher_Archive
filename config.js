/**
 * School Board - 환경 설정
 *
 * [공휴일 API 설정]
 * 공공데이터포털(https://www.data.go.kr)에서 API 키를 발급받아 아래에 입력하세요.
 * 서비스명 : 국경일 및 공휴일 정보 (getRestDeInfo)
 * 주소    : B090041/openapi/service/SpcdeInfoService
 *
 * API 키를 입력하지 않으면 로컬 holidays.json 데이터로 자동 대체됩니다.
 */
window.APP_CONFIG = {
    // ↓ 공공데이터포털 API 키를 이 값에 입력하세요 (빈 문자열이면 로컬 JSON 사용)
    HOLIDAY_API_KEY: ''
};
