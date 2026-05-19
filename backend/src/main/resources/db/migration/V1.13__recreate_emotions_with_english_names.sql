ALTER TABLE report_emotions
    DROP FOREIGN KEY fk_report_emotions_emotion;

DROP TABLE IF EXISTS emotions;

CREATE TABLE emotions (
    emotion_id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    emotion_name VARCHAR(100) NOT NULL,
    UNIQUE KEY uq_emotion_name (emotion_name)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

INSERT INTO emotions (emotion_id, emotion_name) VALUES
    (1, 'HAPPINESS'),
    (2, 'PRIDE'),
    (3, 'EXCITEMENT'),
    (4, 'CALMNESS'),
    (5, 'SATISFACTION'),
    (6, 'GRATITUDE'),
    (7, 'ANGER'),
    (8, 'ANXIETY'),
    (9, 'FEAR'),
    (10, 'SADNESS'),
    (11, 'TIREDNESS'),
    (12, 'DISAPPOINTMENT'),
    (13, 'CURIOSITY'),
    (14, 'CONFUSION'),
    (15, 'BOREDOM');

ALTER TABLE emotions AUTO_INCREMENT = 16;

ALTER TABLE report_emotions
    ADD CONSTRAINT fk_report_emotions_emotion
        FOREIGN KEY (emotion_id) REFERENCES emotions(emotion_id) ON DELETE CASCADE;
