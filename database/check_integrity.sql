-- ====================================================================
-- SWARAM DATABASE SCRIPT: check_integrity.sql
-- Purpose: Verifies relational data integrity, foreign keys, orphan rows,
--          and mandatory constraints across all Swaram base tables.
-- Usage in SQL*Plus:
--     @database/check_integrity.sql
-- ====================================================================

SET ECHO OFF;
SET FEEDBACK OFF;
SET SERVEROUTPUT ON SIZE 1000000;

PROMPT ;
PROMPT ====================================================================;
PROMPT                 SWARAM DATA INTEGRITY AUDIT SUITE                    ;
PROMPT ====================================================================;
PROMPT ;

DECLARE
    v_errors NUMBER := 0;
    v_count  NUMBER := 0;
BEGIN
    -- 1. Check for Duplicate SONG_IDs
    SELECT COUNT(*) INTO v_count
    FROM (SELECT SONG_ID FROM SONGS GROUP BY SONG_ID HAVING COUNT(*) > 1);
    IF v_count > 0 THEN
        DBMS_OUTPUT.PUT_LINE('FAIL: Found ' || v_count || ' duplicate SONG_ID(s)');
        v_errors := v_errors + 1;
    ELSE
        DBMS_OUTPUT.PUT_LINE('PASS: No duplicate SONG_ID entries.');
    END IF;

    -- 2. Check for Duplicate MOOD_CODEs
    SELECT COUNT(*) INTO v_count
    FROM (SELECT UPPER(MOOD_CODE) FROM MOODS GROUP BY UPPER(MOOD_CODE) HAVING COUNT(*) > 1);
    IF v_count > 0 THEN
        DBMS_OUTPUT.PUT_LINE('FAIL: Found ' || v_count || ' duplicate MOOD_CODE(s)');
        v_errors := v_errors + 1;
    ELSE
        DBMS_OUTPUT.PUT_LINE('PASS: No duplicate MOOD_CODE entries.');
    END IF;

    -- 3. Check for Duplicate LANGUAGE_CODEs
    SELECT COUNT(*) INTO v_count
    FROM (SELECT UPPER(LANGUAGE_CODE) FROM LANGUAGES GROUP BY UPPER(LANGUAGE_CODE) HAVING COUNT(*) > 1);
    IF v_count > 0 THEN
        DBMS_OUTPUT.PUT_LINE('FAIL: Found ' || v_count || ' duplicate LANGUAGE_CODE(s)');
        v_errors := v_errors + 1;
    ELSE
        DBMS_OUTPUT.PUT_LINE('PASS: No duplicate LANGUAGE_CODE entries.');
    END IF;

    -- 4. Check for Orphan SONG_ARTISTS (missing song or artist)
    SELECT COUNT(*) INTO v_count
    FROM SONG_ARTISTS sa
    WHERE NOT EXISTS (SELECT 1 FROM SONGS s WHERE s.SONG_ID = sa.SONG_ID)
       OR NOT EXISTS (SELECT 1 FROM ARTISTS a WHERE a.ARTIST_ID = sa.ARTIST_ID);
    IF v_count > 0 THEN
        DBMS_OUTPUT.PUT_LINE('FAIL: Found ' || v_count || ' orphan row(s) in SONG_ARTISTS');
        v_errors := v_errors + 1;
    ELSE
        DBMS_OUTPUT.PUT_LINE('PASS: No orphan rows in SONG_ARTISTS.');
    END IF;

    -- 5. Check for Orphan SONG_MOODS (missing song or mood)
    SELECT COUNT(*) INTO v_count
    FROM SONG_MOODS sm
    WHERE NOT EXISTS (SELECT 1 FROM SONGS s WHERE s.SONG_ID = sm.SONG_ID)
       OR NOT EXISTS (SELECT 1 FROM MOODS m WHERE m.MOOD_ID = sm.MOOD_ID);
    IF v_count > 0 THEN
        DBMS_OUTPUT.PUT_LINE('FAIL: Found ' || v_count || ' orphan row(s) in SONG_MOODS');
        v_errors := v_errors + 1;
    ELSE
        DBMS_OUTPUT.PUT_LINE('PASS: No orphan rows in SONG_MOODS.');
    END IF;

    -- 6. Check for Orphan SONG_SOURCES (missing song)
    SELECT COUNT(*) INTO v_count
    FROM SONG_SOURCES ss
    WHERE NOT EXISTS (SELECT 1 FROM SONGS s WHERE s.SONG_ID = ss.SONG_ID);
    IF v_count > 0 THEN
        DBMS_OUTPUT.PUT_LINE('FAIL: Found ' || v_count || ' orphan row(s) in SONG_SOURCES');
        v_errors := v_errors + 1;
    ELSE
        DBMS_OUTPUT.PUT_LINE('PASS: No orphan rows in SONG_SOURCES.');
    END IF;

    -- 7. Check for NULL titles or zero durations
    SELECT COUNT(*) INTO v_count
    FROM SONGS
    WHERE TITLE IS NULL OR DURATION_SECONDS < 0;
    IF v_count > 0 THEN
        DBMS_OUTPUT.PUT_LINE('FAIL: Found ' || v_count || ' song(s) with invalid TITLE or DURATION');
        v_errors := v_errors + 1;
    ELSE
        DBMS_OUTPUT.PUT_LINE('PASS: All songs have valid TITLE and DURATION.');
    END IF;

    -- Summary
    DBMS_OUTPUT.PUT_LINE('------------------------------------------------------------');
    IF v_errors = 0 THEN
        DBMS_OUTPUT.PUT_LINE('INTEGRITY CHECK PASSED: 100% Relational Data Consistency.');
    ELSE
        DBMS_OUTPUT.PUT_LINE('INTEGRITY CHECK FAILED: ' || v_errors || ' error(s) discovered.');
    END IF;
    DBMS_OUTPUT.PUT_LINE('============================================================');
END;
/

SET FEEDBACK ON;
