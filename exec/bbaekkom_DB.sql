-- MySQL dump 10.13  Distrib 8.0.33, for Win64 (x86_64)
--
-- Host: bbaekkom-mysql.cjcs8co88j5z.ap-northeast-2.rds.amazonaws.com    Database: bbaekkom_prod
-- ------------------------------------------------------
-- Server version	8.0.45

/*!40101 SET @OLD_CHARACTER_SET_CLIENT=@@CHARACTER_SET_CLIENT */;
/*!40101 SET @OLD_CHARACTER_SET_RESULTS=@@CHARACTER_SET_RESULTS */;
/*!40101 SET @OLD_COLLATION_CONNECTION=@@COLLATION_CONNECTION */;
/*!50503 SET NAMES utf8 */;
/*!40103 SET @OLD_TIME_ZONE=@@TIME_ZONE */;
/*!40103 SET TIME_ZONE='+00:00' */;
/*!40014 SET @OLD_UNIQUE_CHECKS=@@UNIQUE_CHECKS, UNIQUE_CHECKS=0 */;
/*!40014 SET @OLD_FOREIGN_KEY_CHECKS=@@FOREIGN_KEY_CHECKS, FOREIGN_KEY_CHECKS=0 */;
/*!40101 SET @OLD_SQL_MODE=@@SQL_MODE, SQL_MODE='NO_AUTO_VALUE_ON_ZERO' */;
/*!40111 SET @OLD_SQL_NOTES=@@SQL_NOTES, SQL_NOTES=0 */;
SET @MYSQLDUMP_TEMP_LOG_BIN = @@SESSION.SQL_LOG_BIN;
SET @@SESSION.SQL_LOG_BIN= 0;

--
-- GTID state at the beginning of the backup 
--

SET @@GLOBAL.GTID_PURGED=/*!80000 '+'*/ '';

--
-- Table structure for table `characters`
--

DROP TABLE IF EXISTS `characters`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `characters` (
  `character_id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `profile_id` bigint unsigned NOT NULL,
  `face_style_id` bigint unsigned NOT NULL,
  `character_name` varchar(20) DEFAULT NULL,
  `object_name` varchar(50) DEFAULT NULL,
  `character_image_url` varchar(2048) NOT NULL,
  `thumbnail_image_url` varchar(2048) NOT NULL,
  `face_position` json NOT NULL,
  `speaking_style` varchar(50) DEFAULT NULL,
  `voice_type` varchar(255) DEFAULT NULL,
  `last_chat_at` timestamp NULL DEFAULT NULL,
  `last_timer_minutes` int unsigned DEFAULT NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`character_id`),
  KEY `fk_characters_to_profiles_idx` (`profile_id`),
  KEY `fk_characters_to_face_styles_idx` (`face_style_id`),
  CONSTRAINT `fk_characters_to_face_styles` FOREIGN KEY (`face_style_id`) REFERENCES `face_styles` (`face_style_id`) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT `fk_characters_to_profiles` FOREIGN KEY (`profile_id`) REFERENCES `profiles` (`profile_id`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=280 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `chat_messages`
--

DROP TABLE IF EXISTS `chat_messages`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `chat_messages` (
  `chat_message_id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `chat_session_id` bigint unsigned NOT NULL,
  `sender_type` enum('USER','SYSTEM') NOT NULL,
  `content` varchar(2000) NOT NULL,
  `response_latency_ms` int unsigned DEFAULT NULL,
  `is_interrupted` bit(1) NOT NULL DEFAULT b'0',
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`chat_message_id`),
  KEY `fk_chat_messages_to_chat_sessions_idx` (`chat_session_id`),
  CONSTRAINT `fk_chat_messages_to_chat_sessions` FOREIGN KEY (`chat_session_id`) REFERENCES `chat_sessions` (`chat_session_id`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=3003 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `chat_sessions`
--

DROP TABLE IF EXISTS `chat_sessions`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `chat_sessions` (
  `chat_session_id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `character_id` bigint unsigned NOT NULL,
  `is_active` bit(1) NOT NULL DEFAULT b'1',
  `requested_timer_minutes` int unsigned NOT NULL,
  `actual_duration_seconds` int unsigned DEFAULT NULL,
  `started_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `ended_at` timestamp NULL DEFAULT NULL,
  `conversation_summary` text,
  PRIMARY KEY (`chat_session_id`),
  KEY `fk_chat_sessions_to_characters` (`character_id`),
  CONSTRAINT `fk_chat_sessions_to_characters` FOREIGN KEY (`character_id`) REFERENCES `characters` (`character_id`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=1015 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `emotions`
--

DROP TABLE IF EXISTS `emotions`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `emotions` (
  `emotion_id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `emotion_name` varchar(100) NOT NULL,
  PRIMARY KEY (`emotion_id`),
  UNIQUE KEY `uq_emotion_name` (`emotion_name`)
) ENGINE=InnoDB AUTO_INCREMENT=16 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `face_styles`
--

DROP TABLE IF EXISTS `face_styles`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `face_styles` (
  `face_style_id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `personality_id` bigint unsigned NOT NULL,
  `style_code` varchar(50) NOT NULL,
  PRIMARY KEY (`face_style_id`),
  UNIQUE KEY `uk_face_styles_style_code` (`style_code`),
  KEY `fk_face_styles_to_personalities_idx` (`personality_id`),
  CONSTRAINT `fk_face_styles_to_personalities` FOREIGN KEY (`personality_id`) REFERENCES `personalities` (`personality_id`) ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=106 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `faces`
--

DROP TABLE IF EXISTS `faces`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `faces` (
  `face_id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `face_style_id` bigint unsigned NOT NULL,
  `emotion` enum('ANGRY','CRY','BORING','HAPPY','LAUGHING') NOT NULL,
  `left_eye_url` varchar(2048) NOT NULL,
  `right_eye_url` varchar(2048) NOT NULL,
  `nose_url` varchar(2048) NOT NULL,
  `mouth_url` varchar(2048) NOT NULL,
  `part_metadata` json NOT NULL,
  PRIMARY KEY (`face_id`),
  UNIQUE KEY `uk_faces_style_emotion` (`face_style_id`,`emotion`),
  KEY `fk_faces_to_face_styles_idx` (`face_style_id`),
  CONSTRAINT `fk_faces_to_face_styles` FOREIGN KEY (`face_style_id`) REFERENCES `face_styles` (`face_style_id`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=318 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `flyway_schema_history`
--

DROP TABLE IF EXISTS `flyway_schema_history`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `flyway_schema_history` (
  `installed_rank` int NOT NULL,
  `version` varchar(50) DEFAULT NULL,
  `description` varchar(200) NOT NULL,
  `type` varchar(20) NOT NULL,
  `script` varchar(1000) NOT NULL,
  `checksum` int DEFAULT NULL,
  `installed_by` varchar(100) NOT NULL,
  `installed_on` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `execution_time` int NOT NULL,
  `success` tinyint(1) NOT NULL,
  PRIMARY KEY (`installed_rank`),
  KEY `flyway_schema_history_s_idx` (`success`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `hidden_prompts`
--

DROP TABLE IF EXISTS `hidden_prompts`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `hidden_prompts` (
  `hidden_prompt_id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `character_id` bigint unsigned NOT NULL,
  `prompt` varchar(300) NOT NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`hidden_prompt_id`),
  KEY `idx_character_id` (`character_id`),
  CONSTRAINT `fk_hidden_prompts_to_characters` FOREIGN KEY (`character_id`) REFERENCES `characters` (`character_id`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=22 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `personalities`
--

DROP TABLE IF EXISTS `personalities`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `personalities` (
  `personality_id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `personality_name` varchar(50) NOT NULL,
  PRIMARY KEY (`personality_id`)
) ENGINE=InnoDB AUTO_INCREMENT=106 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `profiles`
--

DROP TABLE IF EXISTS `profiles`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `profiles` (
  `profile_id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `user_id` bigint unsigned NOT NULL,
  `name` varchar(20) NOT NULL,
  `birth_date` date NOT NULL,
  `gender` enum('FEMALE','MALE') NOT NULL,
  `development_level` tinyint unsigned NOT NULL,
  `last_selected_at` timestamp NULL DEFAULT NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`profile_id`),
  KEY `fk_profiles_to_users_idx` (`user_id`),
  CONSTRAINT `fk_profiles_to_users` FOREIGN KEY (`user_id`) REFERENCES `users` (`user_id`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=45 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `report_development_levels`
--

DROP TABLE IF EXISTS `report_development_levels`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `report_development_levels` (
  `development_level_id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `report_id` bigint unsigned NOT NULL,
  `sentence_completeness_pct` decimal(5,2) NOT NULL,
  `context_understanding_score` decimal(5,2) NOT NULL,
  `mlu_score` decimal(4,2) NOT NULL,
  `mlu_peer_avg_score` decimal(4,2) NOT NULL,
  PRIMARY KEY (`development_level_id`),
  UNIQUE KEY `uq_dev_level_report` (`report_id`),
  CONSTRAINT `fk_dev_level_report` FOREIGN KEY (`report_id`) REFERENCES `reports` (`report_id`) ON DELETE CASCADE,
  CONSTRAINT `report_development_levels_chk_1` CHECK (((`sentence_completeness_pct` >= 0.00) and (`sentence_completeness_pct` <= 100.00))),
  CONSTRAINT `report_development_levels_chk_2` CHECK (((`context_understanding_score` >= 0.00) and (`context_understanding_score` <= 100.00))),
  CONSTRAINT `report_development_levels_chk_3` CHECK (((`mlu_score` >= 0.00) and (`mlu_score` <= 10.00)))
) ENGINE=InnoDB AUTO_INCREMENT=116 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `report_emotions`
--

DROP TABLE IF EXISTS `report_emotions`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `report_emotions` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `report_id` bigint unsigned NOT NULL,
  `emotion_id` bigint unsigned NOT NULL,
  `score` decimal(3,2) NOT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_report_emotion` (`report_id`,`emotion_id`),
  KEY `idx_report_emotions_report` (`report_id`),
  KEY `idx_report_emotions_emotion` (`emotion_id`),
  CONSTRAINT `fk_report_emotions_emotion` FOREIGN KEY (`emotion_id`) REFERENCES `emotions` (`emotion_id`) ON DELETE CASCADE,
  CONSTRAINT `fk_report_emotions_report` FOREIGN KEY (`report_id`) REFERENCES `reports` (`report_id`) ON DELETE CASCADE,
  CONSTRAINT `report_emotions_chk_1` CHECK (((`score` >= 0.00) and (`score` <= 1.00)))
) ENGINE=InnoDB AUTO_INCREMENT=346 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `report_guides`
--

DROP TABLE IF EXISTS `report_guides`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `report_guides` (
  `report_guide_id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `report_id` bigint unsigned NOT NULL,
  `category` enum('COMMUNICATION','EDUCATION') NOT NULL,
  `content` json NOT NULL,
  PRIMARY KEY (`report_guide_id`),
  KEY `idx_guides_report` (`report_id`),
  CONSTRAINT `fk_report_guides_report` FOREIGN KEY (`report_id`) REFERENCES `reports` (`report_id`) ON DELETE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=231 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `report_keywords`
--

DROP TABLE IF EXISTS `report_keywords`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `report_keywords` (
  `report_keyword_id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `report_id` bigint unsigned NOT NULL,
  `keyword` varchar(50) NOT NULL,
  `frequency` int unsigned NOT NULL,
  PRIMARY KEY (`report_keyword_id`),
  KEY `idx_keywords_report` (`report_id`),
  CONSTRAINT `fk_report_keywords_report` FOREIGN KEY (`report_id`) REFERENCES `reports` (`report_id`) ON DELETE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=927 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `reports`
--

DROP TABLE IF EXISTS `reports`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `reports` (
  `report_id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `profile_id` bigint unsigned NOT NULL,
  `period_start_date` date NOT NULL,
  `period_end_date` date NOT NULL,
  `total_chat_sessions` int unsigned NOT NULL,
  `total_chat_duration_seconds` int unsigned NOT NULL,
  `days_after_birth` int unsigned NOT NULL,
  `development_level_snapshot` tinyint unsigned NOT NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `total_words_spoken` int unsigned NOT NULL,
  `parenting_recommendation_summary` text NOT NULL,
  `emotion_summary` text NOT NULL,
  `development_summary` text NOT NULL,
  PRIMARY KEY (`report_id`),
  KEY `idx_reports_profile` (`profile_id`),
  KEY `idx_reports_period` (`period_start_date`,`period_end_date`),
  CONSTRAINT `fk_reports_profile` FOREIGN KEY (`profile_id`) REFERENCES `profiles` (`profile_id`) ON DELETE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=116 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `smartthings_command_logs`
--

DROP TABLE IF EXISTS `smartthings_command_logs`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `smartthings_command_logs` (
  `smartthings_command_log_id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `user_id` bigint unsigned NOT NULL,
  `smartthings_device_id` bigint unsigned NOT NULL,
  `command_type` varchar(50) NOT NULL,
  `request_payload` json NOT NULL,
  `is_success` tinyint(1) NOT NULL DEFAULT '0',
  `status_code` int DEFAULT NULL,
  `error_message` varchar(1000) DEFAULT NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`smartthings_command_log_id`),
  KEY `idx_smartthings_command_logs_user_created_at` (`user_id`,`created_at`),
  KEY `idx_smartthings_command_logs_device_created_at` (`smartthings_device_id`,`created_at`),
  CONSTRAINT `fk_smartthings_command_logs_to_devices` FOREIGN KEY (`smartthings_device_id`) REFERENCES `smartthings_devices` (`smartthings_device_id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `fk_smartthings_command_logs_to_users` FOREIGN KEY (`user_id`) REFERENCES `users` (`user_id`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=99 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `smartthings_connections`
--

DROP TABLE IF EXISTS `smartthings_connections`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `smartthings_connections` (
  `smartthings_connection_id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `user_id` bigint unsigned NOT NULL,
  `access_token_encrypted` varchar(2048) NOT NULL,
  `refresh_token_encrypted` varchar(2048) DEFAULT NULL,
  `scope` varchar(1000) DEFAULT NULL,
  `access_token_expires_at` timestamp NULL DEFAULT NULL,
  `connected_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`smartthings_connection_id`),
  UNIQUE KEY `uk_smartthings_connections_user_id` (`user_id`),
  CONSTRAINT `fk_smartthings_connections_to_users` FOREIGN KEY (`user_id`) REFERENCES `users` (`user_id`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=5 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `smartthings_devices`
--

DROP TABLE IF EXISTS `smartthings_devices`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `smartthings_devices` (
  `smartthings_device_id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `smartthings_connection_id` bigint unsigned NOT NULL,
  `external_device_id` varchar(100) NOT NULL,
  `label` varchar(255) NOT NULL,
  `room_name` varchar(255) DEFAULT NULL,
  `device_type` varchar(50) NOT NULL,
  `capabilities` json NOT NULL,
  `is_active` tinyint(1) NOT NULL DEFAULT '1',
  `is_default` tinyint(1) NOT NULL DEFAULT '0',
  `last_synced_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`smartthings_device_id`),
  UNIQUE KEY `uk_smartthings_devices_connection_external_id` (`smartthings_connection_id`,`external_device_id`),
  KEY `idx_smartthings_devices_connection_active` (`smartthings_connection_id`,`is_active`),
  CONSTRAINT `fk_smartthings_devices_to_connections` FOREIGN KEY (`smartthings_connection_id`) REFERENCES `smartthings_connections` (`smartthings_connection_id`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=6 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `smartthings_settings`
--

DROP TABLE IF EXISTS `smartthings_settings`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `smartthings_settings` (
  `smartthings_setting_id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `setting_key` varchar(100) NOT NULL,
  `setting_value` varchar(100) NOT NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`smartthings_setting_id`),
  UNIQUE KEY `uk_smartthings_settings_setting_key` (`setting_key`)
) ENGINE=InnoDB AUTO_INCREMENT=2 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `users`
--

DROP TABLE IF EXISTS `users`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `users` (
  `user_id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `email` varchar(255) NOT NULL,
  `provider` varchar(50) NOT NULL,
  `pin_hash` varchar(255) DEFAULT NULL,
  `is_push_enabled` bit(1) NOT NULL DEFAULT b'0',
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`user_id`),
  UNIQUE KEY `email_UNIQUE` (`email`)
) ENGINE=InnoDB AUTO_INCREMENT=26 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping events for database 'bbaekkom_prod'
--

--
-- Dumping routines for database 'bbaekkom_prod'
--
SET @@SESSION.SQL_LOG_BIN = @MYSQLDUMP_TEMP_LOG_BIN;
/*!40103 SET TIME_ZONE=@OLD_TIME_ZONE */;

/*!40101 SET SQL_MODE=@OLD_SQL_MODE */;
/*!40014 SET FOREIGN_KEY_CHECKS=@OLD_FOREIGN_KEY_CHECKS */;
/*!40014 SET UNIQUE_CHECKS=@OLD_UNIQUE_CHECKS */;
/*!40101 SET CHARACTER_SET_CLIENT=@OLD_CHARACTER_SET_CLIENT */;
/*!40101 SET CHARACTER_SET_RESULTS=@OLD_CHARACTER_SET_RESULTS */;
/*!40101 SET COLLATION_CONNECTION=@OLD_COLLATION_CONNECTION */;
/*!40111 SET SQL_NOTES=@OLD_SQL_NOTES */;

-- Dump completed on 2026-05-20  9:05:25
