export type SmartThingsCommandTiming = 'BEFORE_SPEECH' | 'AFTER_SPEECH';

export type SmartThingsCommandAction =
  | 'SWITCH'
  | 'SET_BRIGHTNESS'
  | 'SET_COLOR'
  | 'SET_COLOR_TEMPERATURE';

export type SmartThingsCommandParameters = {
  on?: boolean | null;
  brightness?: number | null;
  hue?: number | null;
  saturation?: number | null;
  temperatureKelvin?: number | null;
};

export type SmartThingsCommandPayload = {
  action: SmartThingsCommandAction;
  parameters: SmartThingsCommandParameters;
};

export type SmartThingsConversationCommand = {
  timing: SmartThingsCommandTiming;
  command: SmartThingsCommandPayload;
};

export type SmartThingsCommandExecuteRequest = SmartThingsConversationCommand;

export type SmartThingsReadiness = {
  connected: boolean;
  defaultLightConfigured: boolean;
  commandAvailable: boolean;
};

export type SmartThingsConnection = {
  connected: boolean;
  scope?: string | null;
  connectedAt?: string | null;
  accessTokenExpiresAt?: string | null;
};

export type SmartThingsDevice = {
  id: number;
  externalDeviceId: string;
  label: string;
  roomName?: string | null;
  deviceType: string;
  capabilities: string;
  isDefault: boolean;
  lastSyncedAt: string;
};

export type SmartThingsAuthorizationUrl = {
  authorizationUrl: string;
};
