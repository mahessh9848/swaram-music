-- ====================================================================
-- SWARAM DATABASE SCRIPT: 06_seed_languages.sql
-- Purpose: Seeds standard languages for Swaram music library.
-- Compatible with Oracle Database 11g, 12c, 19c, 21c, 23c and SQL*Plus.
-- ====================================================================

SET ECHO OFF;
SET FEEDBACK OFF;
PROMPT Seeding Swaram languages (Telugu, Hindi, English, Instrumental)...;

INSERT INTO LANGUAGES (LANGUAGE_ID, LANGUAGE_CODE, LANGUAGE_NAME, DISPLAY_ORDER, IS_ACTIVE)
VALUES (1, 'TELUGU', 'Telugu', 1, 'Y');

INSERT INTO LANGUAGES (LANGUAGE_ID, LANGUAGE_CODE, LANGUAGE_NAME, DISPLAY_ORDER, IS_ACTIVE)
VALUES (2, 'HINDI', 'Hindi', 2, 'Y');

INSERT INTO LANGUAGES (LANGUAGE_ID, LANGUAGE_CODE, LANGUAGE_NAME, DISPLAY_ORDER, IS_ACTIVE)
VALUES (3, 'ENGLISH', 'English', 3, 'Y');

INSERT INTO LANGUAGES (LANGUAGE_ID, LANGUAGE_CODE, LANGUAGE_NAME, DISPLAY_ORDER, IS_ACTIVE)
VALUES (4, 'INSTRUMENTAL', 'Instrumental', 4, 'Y');

COMMIT;

PROMPT Swaram languages seeded successfully (4 languages).;
SET FEEDBACK ON;
