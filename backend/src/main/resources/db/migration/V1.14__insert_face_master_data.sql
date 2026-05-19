-- Insert production face master data.
-- This migration is idempotent: existing rows are updated instead of duplicated.
-- Rows that still point to example.com are removed and intentionally not reinserted.

INSERT INTO `personalities` (`personality_id`, `personality_name`) VALUES
  (1, 'prickly'),
  (2, 'shy'),
  (3, 'cheerful') 
ON DUPLICATE KEY UPDATE
  `personality_name` = VALUES(`personality_name`);

INSERT INTO `face_styles` (`face_style_id`, `personality_id`, `style_code`) VALUES
  (1, 1, 'personality_1_default'),
  (2, 2, 'personality_2_default'),
  (3, 3, 'personality_3_default') 
ON DUPLICATE KEY UPDATE
  `personality_id` = VALUES(`personality_id`),
  `style_code` = VALUES(`style_code`);

DELETE FROM `faces`
WHERE `left_eye_url` LIKE 'https://example.com/%'
   OR `right_eye_url` LIKE 'https://example.com/%'
   OR `nose_url` LIKE 'https://example.com/%'
   OR `mouth_url` LIKE 'https://example.com/%';

INSERT INTO `faces` (`face_id`, `face_style_id`, `emotion`, `left_eye_url`, `right_eye_url`, `nose_url`, `mouth_url`, `part_metadata`)
VALUES (1, 1, 'HAPPY', 'https://bbaekkom-s3-132249064905-ap-northeast-2-an.s3.ap-northeast-2.amazonaws.com/faces/prickly/personality_1_default/happy/pricklyHappy_left_eye.png', 'https://bbaekkom-s3-132249064905-ap-northeast-2-an.s3.ap-northeast-2.amazonaws.com/faces/prickly/personality_1_default/happy/pricklyHappy_right_eye.png', 'https://bbaekkom-s3-132249064905-ap-northeast-2-an.s3.ap-northeast-2.amazonaws.com/faces/prickly/personality_1_default/happy/pricklyHappy_nose.png', 'https://bbaekkom-s3-132249064905-ap-northeast-2-an.s3.ap-northeast-2.amazonaws.com/faces/prickly/personality_1_default/happy/pricklyHappy_mouth.png', CAST('{"nose":{"core":{"x":0.0444,"y":0.0549,"width":0.8778,"height":0.8681,"centerX":0.4778,"centerY":0.4835},"file":"pricklyHappy_nose.png","role":"nose","anchor":{"x":0.4778,"y":0.4835,"type":"coreCenter"},"rotation":0,"naturalSize":{"width":90,"height":91}},"mouth":{"core":{"x":0.0155,"y":0.0638,"width":0.9574,"height":0.8617,"centerX":0.4922,"centerY":0.4894},"file":"pricklyHappy_mouth.png","role":"mouth","anchor":{"x":0.4922,"y":0.4894,"type":"coreCenter"},"rotation":0,"naturalSize":{"width":258,"height":94}},"leftEye":{"core":{"x":0.4219,"y":0.0843,"width":0.5234,"height":0.8313,"centerX":0.6875,"centerY":0.506},"file":"pricklyHappy_left_eye.png","role":"leftEye","anchor":{"x":0.6875,"y":0.506,"type":"coreCenter"},"rotation":0,"naturalSize":{"width":128,"height":83}},"rightEye":{"core":{"x":0.4252,"y":0.0843,"width":0.5197,"height":0.8313,"centerX":0.685,"centerY":0.506},"file":"pricklyHappy_right_eye.png","role":"rightEye","anchor":{"x":0.685,"y":0.506,"type":"coreCenter"},"rotation":0,"naturalSize":{"width":127,"height":83}}}' AS JSON))
ON DUPLICATE KEY UPDATE
  `face_style_id` = VALUES(`face_style_id`),
  `emotion` = VALUES(`emotion`),
  `left_eye_url` = VALUES(`left_eye_url`),
  `right_eye_url` = VALUES(`right_eye_url`),
  `nose_url` = VALUES(`nose_url`),
  `mouth_url` = VALUES(`mouth_url`),
  `part_metadata` = VALUES(`part_metadata`);

INSERT INTO `faces` (`face_id`, `face_style_id`, `emotion`, `left_eye_url`, `right_eye_url`, `nose_url`, `mouth_url`, `part_metadata`)
VALUES (3, 1, 'BORING', 'https://bbaekkom-s3-132249064905-ap-northeast-2-an.s3.ap-northeast-2.amazonaws.com/faces/prickly/personality_1_default/boring/pricklyBoring_left_eye.png', 'https://bbaekkom-s3-132249064905-ap-northeast-2-an.s3.ap-northeast-2.amazonaws.com/faces/prickly/personality_1_default/boring/pricklyBoring_right_eye.png', 'https://bbaekkom-s3-132249064905-ap-northeast-2-an.s3.ap-northeast-2.amazonaws.com/faces/prickly/personality_1_default/boring/pricklyBoring_nose.png', 'https://bbaekkom-s3-132249064905-ap-northeast-2-an.s3.ap-northeast-2.amazonaws.com/faces/prickly/personality_1_default/boring/pricklyBoring_mouth.png', CAST('{"nose":{"core":{"x":0.0455,"y":0.0455,"width":0.875,"height":0.9091,"centerX":0.4773,"centerY":0.5},"file":"pricklyBoring_nose.png","role":"nose","anchor":{"x":0.4773,"y":0.5,"type":"coreCenter"},"rotation":0,"naturalSize":{"width":88,"height":88}},"mouth":{"core":{"x":0.0216,"y":0.0339,"width":0.9405,"height":0.9153,"centerX":0.4919,"centerY":0.4915},"file":"pricklyBoring_mouth.png","role":"mouth","anchor":{"x":0.4919,"y":0.4915,"type":"coreCenter"},"rotation":0,"naturalSize":{"width":185,"height":118}},"leftEye":{"core":{"x":0.4891,"y":0.0959,"width":0.4599,"height":0.8219,"centerX":0.7153,"centerY":0.5068},"file":"pricklyBoring_left_eye.png","role":"leftEye","anchor":{"x":0.7153,"y":0.5068,"type":"coreCenter"},"rotation":0,"naturalSize":{"width":137,"height":73}},"rightEye":{"core":{"x":0.5036,"y":0.1081,"width":0.4453,"height":0.7973,"centerX":0.7299,"centerY":0.5135},"file":"pricklyBoring_right_eye.png","role":"rightEye","anchor":{"x":0.7299,"y":0.5135,"type":"coreCenter"},"rotation":0,"naturalSize":{"width":137,"height":74}}}' AS JSON))
ON DUPLICATE KEY UPDATE
  `face_style_id` = VALUES(`face_style_id`),
  `emotion` = VALUES(`emotion`),
  `left_eye_url` = VALUES(`left_eye_url`),
  `right_eye_url` = VALUES(`right_eye_url`),
  `nose_url` = VALUES(`nose_url`),
  `mouth_url` = VALUES(`mouth_url`),
  `part_metadata` = VALUES(`part_metadata`);

INSERT INTO `faces` (`face_id`, `face_style_id`, `emotion`, `left_eye_url`, `right_eye_url`, `nose_url`, `mouth_url`, `part_metadata`)
VALUES (4, 2, 'HAPPY', 'https://bbaekkom-s3-132249064905-ap-northeast-2-an.s3.ap-northeast-2.amazonaws.com/faces/shy/personality_2_default/happy/shyHappy_left_eye.png', 'https://bbaekkom-s3-132249064905-ap-northeast-2-an.s3.ap-northeast-2.amazonaws.com/faces/shy/personality_2_default/happy/shyHappy_right_eye.png', 'https://bbaekkom-s3-132249064905-ap-northeast-2-an.s3.ap-northeast-2.amazonaws.com/faces/shy/personality_2_default/happy/shyHappy_nose.png', 'https://bbaekkom-s3-132249064905-ap-northeast-2-an.s3.ap-northeast-2.amazonaws.com/faces/shy/personality_2_default/happy/shyHappy_mouth.png', CAST('{"nose":{"core":{"x":0.0548,"y":0.0851,"width":0.8904,"height":0.8298,"centerX":0.4932,"centerY":0.4894},"file":"shyHappy_nose.png","role":"nose","anchor":{"x":0.4932,"y":0.4894,"type":"coreCenter"},"rotation":0,"naturalSize":{"width":73,"height":47}},"mouth":{"core":{"x":0.037,"y":0.0667,"width":0.9259,"height":0.8667,"centerX":0.5,"centerY":0.5},"file":"shyHappy_mouth.png","role":"mouth","anchor":{"x":0.5,"y":0.5,"type":"coreCenter"},"rotation":0,"naturalSize":{"width":108,"height":60}},"leftEye":{"core":{"x":0.0377,"y":0.0381,"width":0.9245,"height":0.9238,"centerX":0.5,"centerY":0.4952},"file":"shyHappy_left_eye.png","role":"leftEye","anchor":{"x":0.5,"y":0.4952,"type":"coreCenter"},"rotation":0,"naturalSize":{"width":106,"height":105}},"rightEye":{"core":{"x":0.0377,"y":0.0377,"width":0.9245,"height":0.9245,"centerX":0.5,"centerY":0.5},"file":"shyHappy_right_eye.png","role":"rightEye","anchor":{"x":0.5,"y":0.5,"type":"coreCenter"},"rotation":0,"naturalSize":{"width":106,"height":106}}}' AS JSON))
ON DUPLICATE KEY UPDATE
  `face_style_id` = VALUES(`face_style_id`),
  `emotion` = VALUES(`emotion`),
  `left_eye_url` = VALUES(`left_eye_url`),
  `right_eye_url` = VALUES(`right_eye_url`),
  `nose_url` = VALUES(`nose_url`),
  `mouth_url` = VALUES(`mouth_url`),
  `part_metadata` = VALUES(`part_metadata`);

INSERT INTO `faces` (`face_id`, `face_style_id`, `emotion`, `left_eye_url`, `right_eye_url`, `nose_url`, `mouth_url`, `part_metadata`)
VALUES (5, 2, 'CRY', 'https://bbaekkom-s3-132249064905-ap-northeast-2-an.s3.ap-northeast-2.amazonaws.com/faces/shy/personality_2_default/cry/shyCry_left_eye.png', 'https://bbaekkom-s3-132249064905-ap-northeast-2-an.s3.ap-northeast-2.amazonaws.com/faces/shy/personality_2_default/cry/shyCry_right_eye.png', 'https://bbaekkom-s3-132249064905-ap-northeast-2-an.s3.ap-northeast-2.amazonaws.com/faces/shy/personality_2_default/cry/shyCry_nose.png', 'https://bbaekkom-s3-132249064905-ap-northeast-2-an.s3.ap-northeast-2.amazonaws.com/faces/shy/personality_2_default/cry/shyCry_mouth.png', CAST('{"nose":{"core":{"x":0.0556,"y":0.0833,"width":0.8889,"height":0.8333,"centerX":0.5,"centerY":0.5},"file":"shyCry_nose.png","role":"nose","anchor":{"x":0.5,"y":0.5,"type":"coreCenter"},"rotation":0,"naturalSize":{"width":72,"height":48}},"mouth":{"core":{"x":0.037,"y":0.0667,"width":0.9259,"height":0.8667,"centerX":0.5,"centerY":0.5},"file":"shyCry_mouth.png","role":"mouth","anchor":{"x":0.5,"y":0.5,"type":"coreCenter"},"rotation":0,"naturalSize":{"width":108,"height":60}},"leftEye":{"core":{"x":0.0385,"y":0.2734,"width":0.9231,"height":0.6978,"centerX":0.5,"centerY":0.6187},"file":"shyCry_left_eye.png","role":"leftEye","anchor":{"x":0.5,"y":0.6187,"type":"coreCenter"},"rotation":0,"naturalSize":{"width":104,"height":139}},"rightEye":{"core":{"x":0.0385,"y":0.2734,"width":0.9231,"height":0.6978,"centerX":0.5,"centerY":0.6187},"file":"shyCry_right_eye.png","role":"rightEye","anchor":{"x":0.5,"y":0.6187,"type":"coreCenter"},"rotation":0,"naturalSize":{"width":104,"height":139}}}' AS JSON))
ON DUPLICATE KEY UPDATE
  `face_style_id` = VALUES(`face_style_id`),
  `emotion` = VALUES(`emotion`),
  `left_eye_url` = VALUES(`left_eye_url`),
  `right_eye_url` = VALUES(`right_eye_url`),
  `nose_url` = VALUES(`nose_url`),
  `mouth_url` = VALUES(`mouth_url`),
  `part_metadata` = VALUES(`part_metadata`);

INSERT INTO `faces` (`face_id`, `face_style_id`, `emotion`, `left_eye_url`, `right_eye_url`, `nose_url`, `mouth_url`, `part_metadata`)
VALUES (7, 3, 'HAPPY', 'https://bbaekkom-s3-132249064905-ap-northeast-2-an.s3.ap-northeast-2.amazonaws.com/faces/cheerful/personality_3_default/happy/cheerfulHappy_left_eye.png', 'https://bbaekkom-s3-132249064905-ap-northeast-2-an.s3.ap-northeast-2.amazonaws.com/faces/cheerful/personality_3_default/happy/cheerfulHappy_right_eye.png', 'https://bbaekkom-s3-132249064905-ap-northeast-2-an.s3.ap-northeast-2.amazonaws.com/faces/cheerful/personality_3_default/happy/cheerfulHappy_nose.png', 'https://bbaekkom-s3-132249064905-ap-northeast-2-an.s3.ap-northeast-2.amazonaws.com/faces/cheerful/personality_3_default/happy/cheerfulHappy_mouth.png', CAST('{"nose":{"core":{"x":0.0465,"y":0.0755,"width":0.907,"height":0.8491,"centerX":0.5,"centerY":0.4906},"file":"cheerfulHappy_nose.png","role":"nose","anchor":{"x":0.5,"y":0.4906,"type":"coreCenter"},"rotation":0,"naturalSize":{"width":86,"height":53}},"mouth":{"core":{"x":0.0223,"y":0.0667,"width":0.9553,"height":0.8667,"centerX":0.4972,"centerY":0.5},"file":"cheerfulHappy_mouth.png","role":"mouth","anchor":{"x":0.4972,"y":0.5,"type":"coreCenter"},"rotation":0,"naturalSize":{"width":179,"height":60}},"leftEye":{"core":{"x":0.0408,"y":0.0482,"width":0.9184,"height":0.9036,"centerX":0.5,"centerY":0.506},"file":"cheerfulHappy_left_eye.png","role":"leftEye","anchor":{"x":0.5,"y":0.506,"type":"coreCenter"},"rotation":0,"naturalSize":{"width":98,"height":83}},"rightEye":{"core":{"x":0.0404,"y":0.0482,"width":0.9192,"height":0.9036,"centerX":0.5051,"centerY":0.506},"file":"cheerfulHappy_right_eye.png","role":"rightEye","anchor":{"x":0.5051,"y":0.506,"type":"coreCenter"},"rotation":0,"naturalSize":{"width":99,"height":83}}}' AS JSON))
ON DUPLICATE KEY UPDATE
  `face_style_id` = VALUES(`face_style_id`),
  `emotion` = VALUES(`emotion`),
  `left_eye_url` = VALUES(`left_eye_url`),
  `right_eye_url` = VALUES(`right_eye_url`),
  `nose_url` = VALUES(`nose_url`),
  `mouth_url` = VALUES(`mouth_url`),
  `part_metadata` = VALUES(`part_metadata`);

INSERT INTO `faces` (`face_id`, `face_style_id`, `emotion`, `left_eye_url`, `right_eye_url`, `nose_url`, `mouth_url`, `part_metadata`)
VALUES (8, 3, 'LAUGHING', 'https://bbaekkom-s3-132249064905-ap-northeast-2-an.s3.ap-northeast-2.amazonaws.com/faces/cheerful/personality_3_default/laughing/cheerfulLaughing_left_eye.png', 'https://bbaekkom-s3-132249064905-ap-northeast-2-an.s3.ap-northeast-2.amazonaws.com/faces/cheerful/personality_3_default/laughing/cheerfulLaughing_right_eye.png', 'https://bbaekkom-s3-132249064905-ap-northeast-2-an.s3.ap-northeast-2.amazonaws.com/faces/cheerful/personality_3_default/laughing/cheerfulLaughing_nose.png', 'https://bbaekkom-s3-132249064905-ap-northeast-2-an.s3.ap-northeast-2.amazonaws.com/faces/cheerful/personality_3_default/laughing/cheerfulLaughing_mouth.png', CAST('{"nose":{"core":{"x":0.05,"y":0.08,"width":0.9,"height":0.84,"centerX":0.5,"centerY":0.5},"file":"cheerfulLaughing_nose.png","role":"nose","anchor":{"x":0.5,"y":0.5,"type":"coreCenter"},"rotation":0,"naturalSize":{"width":80,"height":50}},"mouth":{"core":{"x":0.0135,"y":0.0225,"width":0.9731,"height":0.9551,"centerX":0.4983,"centerY":0.5},"file":"cheerfulLaughing_mouth.png","role":"mouth","anchor":{"x":0.4983,"y":0.5,"type":"coreCenter"},"rotation":0,"naturalSize":{"width":297,"height":178}},"leftEye":{"core":{"x":0.0495,"y":0.0698,"width":0.8911,"height":0.8837,"centerX":0.495,"centerY":0.5116},"file":"cheerfulLaughing_left_eye.png","role":"leftEye","anchor":{"x":0.495,"y":0.5116,"type":"coreCenter"},"rotation":0,"naturalSize":{"width":101,"height":86}},"rightEye":{"core":{"x":0.05,"y":0.0698,"width":0.9,"height":0.8837,"centerX":0.5,"centerY":0.5116},"file":"cheerfulLaughing_right_eye.png","role":"rightEye","anchor":{"x":0.5,"y":0.5116,"type":"coreCenter"},"rotation":0,"naturalSize":{"width":100,"height":86}}}' AS JSON))
ON DUPLICATE KEY UPDATE
  `face_style_id` = VALUES(`face_style_id`),
  `emotion` = VALUES(`emotion`),
  `left_eye_url` = VALUES(`left_eye_url`),
  `right_eye_url` = VALUES(`right_eye_url`),
  `nose_url` = VALUES(`nose_url`),
  `mouth_url` = VALUES(`mouth_url`),
  `part_metadata` = VALUES(`part_metadata`);

INSERT INTO `faces` (`face_id`, `face_style_id`, `emotion`, `left_eye_url`, `right_eye_url`, `nose_url`, `mouth_url`, `part_metadata`)
VALUES (9, 3, 'CRY', 'https://bbaekkom-s3-132249064905-ap-northeast-2-an.s3.ap-northeast-2.amazonaws.com/faces/cheerful/personality_3_default/cry/cheerfulCry_left_eye.png', 'https://bbaekkom-s3-132249064905-ap-northeast-2-an.s3.ap-northeast-2.amazonaws.com/faces/cheerful/personality_3_default/cry/cheerfulCry_right_eye.png', 'https://bbaekkom-s3-132249064905-ap-northeast-2-an.s3.ap-northeast-2.amazonaws.com/faces/cheerful/personality_3_default/cry/cheerfulCry_nose.png', 'https://bbaekkom-s3-132249064905-ap-northeast-2-an.s3.ap-northeast-2.amazonaws.com/faces/cheerful/personality_3_default/cry/cheerfulCry_mouth.png', CAST('{"nose":{"core":{"x":0.0465,"y":0.0741,"width":0.907,"height":0.8519,"centerX":0.5,"centerY":0.5},"file":"cheerfulCry_nose.png","role":"nose","anchor":{"x":0.5,"y":0.5,"type":"coreCenter"},"rotation":0,"naturalSize":{"width":86,"height":54}},"mouth":{"core":{"x":0.0449,"y":0.0714,"width":0.9101,"height":0.8571,"centerX":0.4944,"centerY":0.5},"file":"cheerfulCry_mouth.png","role":"mouth","anchor":{"x":0.4944,"y":0.5,"type":"coreCenter"},"rotation":0,"naturalSize":{"width":89,"height":56}},"leftEye":{"core":{"x":0.0404,"y":0.04,"width":0.9192,"height":0.76,"centerX":0.5051,"centerY":0.42},"file":"cheerfulCry_left_eye.png","role":"leftEye","anchor":{"x":0.5051,"y":0.42,"type":"coreCenter"},"rotation":0,"naturalSize":{"width":99,"height":100}},"rightEye":{"core":{"x":0.0408,"y":0.0404,"width":0.9184,"height":0.7677,"centerX":0.5,"centerY":0.4242},"file":"cheerfulCry_right_eye.png","role":"rightEye","anchor":{"x":0.5,"y":0.4242,"type":"coreCenter"},"rotation":0,"naturalSize":{"width":98,"height":99}}}' AS JSON))
ON DUPLICATE KEY UPDATE
  `face_style_id` = VALUES(`face_style_id`),
  `emotion` = VALUES(`emotion`),
  `left_eye_url` = VALUES(`left_eye_url`),
  `right_eye_url` = VALUES(`right_eye_url`),
  `nose_url` = VALUES(`nose_url`),
  `mouth_url` = VALUES(`mouth_url`),
  `part_metadata` = VALUES(`part_metadata`);

INSERT INTO `faces` (`face_id`, `face_style_id`, `emotion`, `left_eye_url`, `right_eye_url`, `nose_url`, `mouth_url`, `part_metadata`)
VALUES (10, 1, 'LAUGHING', 'https://bbaekkom-s3-132249064905-ap-northeast-2-an.s3.ap-northeast-2.amazonaws.com/faces/prickly/personality_1_default/laughing/pricklyLaughing_left_eye.png', 'https://bbaekkom-s3-132249064905-ap-northeast-2-an.s3.ap-northeast-2.amazonaws.com/faces/prickly/personality_1_default/laughing/pricklyLaughing_right_eye.png', 'https://bbaekkom-s3-132249064905-ap-northeast-2-an.s3.ap-northeast-2.amazonaws.com/faces/prickly/personality_1_default/laughing/pricklyLaughing_nose.png', 'https://bbaekkom-s3-132249064905-ap-northeast-2-an.s3.ap-northeast-2.amazonaws.com/faces/prickly/personality_1_default/laughing/pricklyLaughing_mouth.png', CAST('{"nose":{"core":{"x":0.0769,"y":0.0822,"width":0.8681,"height":0.8219,"centerX":0.5055,"centerY":0.4932},"file":"pricklyLaughing_nose.png","role":"nose","anchor":{"x":0.5055,"y":0.4932,"type":"coreCenter"},"rotation":0,"naturalSize":{"width":91,"height":73}},"mouth":{"core":{"x":0.0252,"y":0.0333,"width":0.9538,"height":0.9083,"centerX":0.5,"centerY":0.4833},"file":"pricklyLaughing_mouth.png","role":"mouth","anchor":{"x":0.5,"y":0.4833,"type":"coreCenter"},"rotation":0,"naturalSize":{"width":238,"height":120}},"leftEye":{"core":{"x":0.5071,"y":0.1585,"width":0.4429,"height":0.7561,"centerX":0.7286,"centerY":0.5366},"file":"pricklyLaughing_left_eye.png","role":"leftEye","anchor":{"x":0.7286,"y":0.5366,"type":"coreCenter"},"rotation":0,"naturalSize":{"width":140,"height":82}},"rightEye":{"core":{"x":0.5,"y":0.2625,"width":0.45,"height":0.65,"centerX":0.7286,"centerY":0.5875},"file":"pricklyLaughing_right_eye.png","role":"rightEye","anchor":{"x":0.7286,"y":0.5875,"type":"coreCenter"},"rotation":0,"naturalSize":{"width":140,"height":80}}}' AS JSON))
ON DUPLICATE KEY UPDATE
  `face_style_id` = VALUES(`face_style_id`),
  `emotion` = VALUES(`emotion`),
  `left_eye_url` = VALUES(`left_eye_url`),
  `right_eye_url` = VALUES(`right_eye_url`),
  `nose_url` = VALUES(`nose_url`),
  `mouth_url` = VALUES(`mouth_url`),
  `part_metadata` = VALUES(`part_metadata`);

INSERT INTO `faces` (`face_id`, `face_style_id`, `emotion`, `left_eye_url`, `right_eye_url`, `nose_url`, `mouth_url`, `part_metadata`)
VALUES (11, 2, 'LAUGHING', 'https://bbaekkom-s3-132249064905-ap-northeast-2-an.s3.ap-northeast-2.amazonaws.com/faces/shy/personality_2_default/laughing/shyLaughing_left_eye.png', 'https://bbaekkom-s3-132249064905-ap-northeast-2-an.s3.ap-northeast-2.amazonaws.com/faces/shy/personality_2_default/laughing/shyLaughing_right_eye.png', 'https://bbaekkom-s3-132249064905-ap-northeast-2-an.s3.ap-northeast-2.amazonaws.com/faces/shy/personality_2_default/laughing/shyLaughing_nose.png', 'https://bbaekkom-s3-132249064905-ap-northeast-2-an.s3.ap-northeast-2.amazonaws.com/faces/shy/personality_2_default/laughing/shyLaughing_mouth.png', CAST('{"nose":{"core":{"x":0.0533,"y":0.0816,"width":0.8933,"height":0.8367,"centerX":0.4933,"centerY":0.4898},"file":"shyLaughing_nose.png","role":"nose","anchor":{"x":0.4933,"y":0.4898,"type":"coreCenter"},"rotation":0,"naturalSize":{"width":75,"height":49}},"mouth":{"core":{"x":0.037,"y":0.0678,"width":0.9259,"height":0.8644,"centerX":0.5,"centerY":0.4915},"file":"shyLaughing_mouth.png","role":"mouth","anchor":{"x":0.5,"y":0.4915,"type":"coreCenter"},"rotation":0,"naturalSize":{"width":108,"height":59}},"leftEye":{"core":{"x":0.044,"y":0.0597,"width":0.9121,"height":0.8806,"centerX":0.5055,"centerY":0.5075},"file":"shyLaughing_left_eye.png","role":"leftEye","anchor":{"x":0.5055,"y":0.5075,"type":"coreCenter"},"rotation":0,"naturalSize":{"width":91,"height":67}},"rightEye":{"core":{"x":0.0444,"y":0.0606,"width":0.9111,"height":0.8788,"centerX":0.5,"centerY":0.5},"file":"shyLaughing_right_eye.png","role":"rightEye","anchor":{"x":0.5,"y":0.5,"type":"coreCenter"},"rotation":0,"naturalSize":{"width":90,"height":66}}}' AS JSON))
ON DUPLICATE KEY UPDATE
  `face_style_id` = VALUES(`face_style_id`),
  `emotion` = VALUES(`emotion`),
  `left_eye_url` = VALUES(`left_eye_url`),
  `right_eye_url` = VALUES(`right_eye_url`),
  `nose_url` = VALUES(`nose_url`),
  `mouth_url` = VALUES(`mouth_url`),
  `part_metadata` = VALUES(`part_metadata`);

