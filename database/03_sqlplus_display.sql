-- ====================================================================
-- SWARAM DATABASE SCRIPT: 03_sqlplus_display.sql
-- Purpose: Formats SQL*Plus output for clear, beautiful terminal display
--          without column wrapping. Uses base tables with direct JOINs.
-- Usage in SQL*Plus:
--     @database/03_sqlplus_display.sql
-- ====================================================================

SET LINESIZE 220;
SET PAGESIZE 100;
SET FEEDBACK ON;
SET TAB OFF;
SET WRAP OFF;

PROMPT ;
PROMPT ====================================================================;
PROMPT                  SWARAM RELATIONAL BASE TABLES DISPLAY               ;
PROMPT ====================================================================;
PROMPT ;

-- Format Columns
COLUMN SONG_ID          FORMAT 9999     HEADING 'ID';
COLUMN TITLE            FORMAT A24      HEADING 'TITLE';
COLUMN ARTIST           FORMAT A16      HEADING 'ARTIST';
COLUMN DURATION_SECONDS FORMAT 9999     HEADING 'SECS';
COLUMN RELEASE_YEAR     FORMAT 9999     HEADING 'YEAR';
COLUMN LANGUAGE_NAME    FORMAT A14      HEADING 'LANGUAGE';
COLUMN MOOD_CODE        FORMAT A12      HEADING 'MOOD';
COLUMN SOURCE_TYPE      FORMAT A10      HEADING 'SRC_TYPE';
COLUMN SOURCE_REFERENCE FORMAT A26      HEADING 'SOURCE_REF';
COLUMN IS_ACTIVE        FORMAT A3       HEADING 'ACT';
COLUMN IS_DELETED       FORMAT 9        HEADING 'DEL';

PROMPT 1. ALL ACTIVE SONGS (Direct JOIN: SONGS + ARTISTS + LANGUAGES + SOURCES);
PROMPT ------------------------------------------------------------------------------------------------;

SELECT
    s.SONG_ID,
    s.TITLE,
    NVL(a.ARTIST_NAME, 'Swaram') AS ARTIST,
    s.DURATION_SECONDS,
    s.RELEASE_YEAR,
    NVL(l.LANGUAGE_NAME, NVL(s.LANGUAGE, 'Instrumental')) AS LANGUAGE_NAME,
    ss.SOURCE_TYPE,
    ss.SOURCE_REFERENCE,
    s.IS_ACTIVE
FROM SONGS s
LEFT JOIN LANGUAGES l
    ON s.LANGUAGE_ID = l.LANGUAGE_ID
LEFT JOIN SONG_ARTISTS sa
    ON s.SONG_ID = sa.SONG_ID AND sa.ARTIST_ROLE = 'PRIMARY'
LEFT JOIN ARTISTS a
    ON sa.ARTIST_ID = a.ARTIST_ID
LEFT JOIN SONG_SOURCES ss
    ON s.SONG_ID = ss.SONG_ID AND ss.IS_PRIMARY = 'Y'
WHERE s.IS_DELETED = 0
ORDER BY s.SONG_ID;

PROMPT ;
PROMPT 2. SONGS BY MOOD & RELEVANCE (Direct JOIN: SONGS + SONG_MOODS + MOODS + ARTISTS);
PROMPT ------------------------------------------------------------------------------------------------;

COLUMN RELEVANCE FORMAT 0.99 HEADING 'REL';

SELECT
    m.MOOD_CODE,
    s.SONG_ID,
    s.TITLE,
    NVL(a.ARTIST_NAME, 'Swaram') AS ARTIST,
    s.DURATION_SECONDS,
    NVL(l.LANGUAGE_NAME, NVL(s.LANGUAGE, 'Instrumental')) AS LANGUAGE_NAME,
    sm.RELEVANCE
FROM SONG_MOODS sm
JOIN MOODS m
    ON sm.MOOD_ID = m.MOOD_ID
JOIN SONGS s
    ON sm.SONG_ID = s.SONG_ID
LEFT JOIN LANGUAGES l
    ON s.LANGUAGE_ID = l.LANGUAGE_ID
LEFT JOIN SONG_ARTISTS sa
    ON s.SONG_ID = sa.SONG_ID AND sa.ARTIST_ROLE = 'PRIMARY'
LEFT JOIN ARTISTS a
    ON sa.ARTIST_ID = a.ARTIST_ID
WHERE s.IS_DELETED = 0
ORDER BY m.MOOD_ID, sm.RELEVANCE DESC, s.SONG_ID;

PROMPT ;
PROMPT 3. SUPPORTED LANGUAGES BASE TABLE;
PROMPT ------------------------------------------------------------------------------------------------;

COLUMN LANGUAGE_ID   FORMAT 9999 HEADING 'ID';
COLUMN LANGUAGE_CODE FORMAT A15  HEADING 'CODE';
COLUMN DISPLAY_ORDER FORMAT 999  HEADING 'ORD';

SELECT
    LANGUAGE_ID,
    LANGUAGE_CODE,
    LANGUAGE_NAME,
    DISPLAY_ORDER,
    IS_ACTIVE
FROM LANGUAGES
ORDER BY DISPLAY_ORDER;

PROMPT ;
PROMPT 4. CORE MOODS BASE TABLE;
PROMPT ------------------------------------------------------------------------------------------------;

COLUMN MOOD_ID      FORMAT 9999 HEADING 'ID';
COLUMN MOOD_NAME    FORMAT A14  HEADING 'NAME';
COLUMN DESCRIPTION  FORMAT A45  HEADING 'DESCRIPTION';

SELECT
    MOOD_ID,
    MOOD_CODE,
    MOOD_NAME,
    DESCRIPTION,
    IS_ACTIVE
FROM MOODS
ORDER BY DISPLAY_ORDER;

PROMPT ;
PROMPT ====================================================================;
PROMPT                 END OF SWARAM SQL*PLUS DISPLAY SUITE                 ;
PROMPT ====================================================================;
PROMPT ;
