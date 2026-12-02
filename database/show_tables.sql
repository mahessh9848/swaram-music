-- ====================================================================
-- SWARAM TABLE INSPECTION SCRIPT: show_tables.sql
-- Displays all Swaram base tables cleanly in SQL*Plus tabular format.
-- Usage in SQL*Plus:
--     @database/show_tables.sql
-- ====================================================================

@@format.sql;

PROMPT ;
PROMPT ====================================================================;
PROMPT                        LANGUAGES TABLE                               ;
PROMPT ====================================================================;
SELECT LANGUAGE_ID, LANGUAGE_CODE, LANGUAGE_NAME, DISPLAY_ORDER, IS_ACTIVE 
FROM LANGUAGES 
ORDER BY DISPLAY_ORDER;

PROMPT ;
PROMPT ====================================================================;
PROMPT                          MOODS TABLE                                 ;
PROMPT ====================================================================;
SELECT MOOD_ID, MOOD_CODE, MOOD_NAME, DISPLAY_ORDER, IS_ACTIVE 
FROM MOODS 
ORDER BY DISPLAY_ORDER;

PROMPT ;
PROMPT ====================================================================;
PROMPT                         ARTISTS TABLE                                ;
PROMPT ====================================================================;
SELECT ARTIST_ID, ARTIST_NAME, COUNTRY 
FROM ARTISTS 
ORDER BY ARTIST_ID;

PROMPT ;
PROMPT ====================================================================;
PROMPT                          ALBUMS TABLE                                ;
PROMPT ====================================================================;
SELECT ALBUM_ID, ALBUM_TITLE, ARTIST_ID, RELEASE_YEAR 
FROM ALBUMS 
ORDER BY ALBUM_ID;

PROMPT ;
PROMPT ====================================================================;
PROMPT                          SONGS TABLE                                 ;
PROMPT ====================================================================;
SELECT SONG_ID, TITLE, DURATION_SECONDS, RELEASE_YEAR, LANGUAGE_ID, LANGUAGE, IS_ACTIVE 
FROM SONGS 
WHERE IS_DELETED = 0 
ORDER BY SONG_ID;

PROMPT ;
PROMPT ====================================================================;
PROMPT                       SONG_MOODS TABLE                               ;
PROMPT ====================================================================;
SELECT SONG_ID, MOOD_ID, RELEVANCE 
FROM SONG_MOODS 
ORDER BY MOOD_ID, SONG_ID;

PROMPT ;
PROMPT ====================================================================;
PROMPT                      SONG_SOURCES TABLE                              ;
PROMPT ====================================================================;
SELECT SOURCE_ID, SONG_ID, SOURCE_TYPE, SOURCE_REFERENCE, IS_PRIMARY 
FROM SONG_SOURCES 
ORDER BY SONG_ID;

PROMPT ;
PROMPT ====================================================================;
PROMPT                        PLAYLISTS TABLE                               ;
PROMPT ====================================================================;
SELECT PLAYLIST_ID, MOOD_ID, PLAYLIST_NAME, IS_SYSTEM, IS_ACTIVE 
FROM PLAYLISTS 
ORDER BY MOOD_ID, PLAYLIST_ID;
