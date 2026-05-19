CREATE TABLE smartthings_settings (
  smartthings_setting_id bigint unsigned NOT NULL AUTO_INCREMENT,
  setting_key varchar(100) NOT NULL,
  setting_value varchar(100) NOT NULL,
  created_at timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (smartthings_setting_id),
  UNIQUE KEY uk_smartthings_settings_setting_key (setting_key)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

INSERT INTO smartthings_settings (setting_key, setting_value)
VALUES ('dev_light_option', 'false');

CREATE TABLE smartthings_connections (
  smartthings_connection_id bigint unsigned NOT NULL AUTO_INCREMENT,
  user_id bigint unsigned NOT NULL,
  access_token_encrypted varchar(2048) NOT NULL,
  refresh_token_encrypted varchar(2048) DEFAULT NULL,
  scope varchar(1000) DEFAULT NULL,
  access_token_expires_at timestamp NULL DEFAULT NULL,
  connected_at timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (smartthings_connection_id),
  UNIQUE KEY uk_smartthings_connections_user_id (user_id),
  CONSTRAINT fk_smartthings_connections_to_users
    FOREIGN KEY (user_id) REFERENCES users (user_id)
    ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE smartthings_devices (
  smartthings_device_id bigint unsigned NOT NULL AUTO_INCREMENT,
  smartthings_connection_id bigint unsigned NOT NULL,
  external_device_id varchar(100) NOT NULL,
  label varchar(255) NOT NULL,
  room_name varchar(255) DEFAULT NULL,
  device_type varchar(50) NOT NULL,
  capabilities json NOT NULL,
  is_active tinyint(1) NOT NULL DEFAULT 1,
  is_default tinyint(1) NOT NULL DEFAULT 0,
  last_synced_at timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  created_at timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (smartthings_device_id),
  UNIQUE KEY uk_smartthings_devices_connection_external_id (smartthings_connection_id, external_device_id),
  KEY idx_smartthings_devices_connection_active (smartthings_connection_id, is_active),
  CONSTRAINT fk_smartthings_devices_to_connections
    FOREIGN KEY (smartthings_connection_id) REFERENCES smartthings_connections (smartthings_connection_id)
    ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE smartthings_command_logs (
  smartthings_command_log_id bigint unsigned NOT NULL AUTO_INCREMENT,
  user_id bigint unsigned NOT NULL,
  smartthings_device_id bigint unsigned NOT NULL,
  command_type varchar(50) NOT NULL,
  request_payload json NOT NULL,
  is_success tinyint(1) NOT NULL DEFAULT 0,
  status_code int DEFAULT NULL,
  error_message varchar(1000) DEFAULT NULL,
  created_at timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (smartthings_command_log_id),
  KEY idx_smartthings_command_logs_user_created_at (user_id, created_at),
  KEY idx_smartthings_command_logs_device_created_at (smartthings_device_id, created_at),
  CONSTRAINT fk_smartthings_command_logs_to_users
    FOREIGN KEY (user_id) REFERENCES users (user_id)
    ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT fk_smartthings_command_logs_to_devices
    FOREIGN KEY (smartthings_device_id) REFERENCES smartthings_devices (smartthings_device_id)
    ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
