-- Keep existing choices and allow an unanswered list for open-ended questions.
create or replace function public.enghub_valid_study_question(question jsonb)
returns boolean
language sql immutable set search_path = ''
as $$
  select case when jsonb_typeof(question->'choices') = 'array' then coalesce(
    jsonb_typeof(question->'prompt') = 'string'
    and length(btrim(question->>'prompt')) between 1 and 800
    and jsonb_array_length(question->'choices') between 0 and 3
    and (jsonb_typeof(question->'answer') = 'null' or (
      jsonb_typeof(question->'answer') = 'number'
      and case when question->>'answer' in ('0', '1', '2')
        then (question->>'answer')::integer < jsonb_array_length(question->'choices')
        else false end
    ))
    and (
      select count(distinct btrim(choice #>> '{}')) = jsonb_array_length(question->'choices')
      from jsonb_array_elements(question->'choices') as options(choice)
      where jsonb_typeof(choice) = 'string' and length(btrim(choice #>> '{}')) between 1 and 240
    ), false) else false end
$$;
