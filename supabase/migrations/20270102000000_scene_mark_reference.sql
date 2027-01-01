-- 피드백 평가에 「참고」를 더한다(2027-01-01 사용자 결정). 방법 설명과 플레이 예시가 들어갈 곳이다. 앞의 값은 그대로다.
alter table public.scenes drop constraint if exists scenes_mark_check;
alter table public.scenes add constraint scenes_mark_check check (mark in ('', '잘한 점', '아쉬운 점', '질문', '참고'));
