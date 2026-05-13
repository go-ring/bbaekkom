# Default prompt for object-to-character image generation.
DEFAULT_CHARACTER_PROMPT = """
Create a cute child-friendly character version of the uploaded object.

Non-negotiable shape rules:
- Keep the character as the original object itself, with one clear cartoon face on the front.
- Preserve the object's main silhouette, proportions, dominant colors, material feel, and identity-defining non-text details such as buttons, seams, handles, holes, slots, hardware, and distinctive color blocks or patterns.
- Remove or simplify readable text-like details: no printed characters, letters, numbers, words, logos, brand marks, labels, stickers with writing, barcodes, QR codes, tiny UI text, or symbolic text decorations.
- Do not turn it into an animal, human, plush doll, robot, or generic mascot body.
- Do not add any new body parts: no arms, no hands, no legs, no feet, no ears, no tail, no hair, no accessories.
- Do not create side flaps, oval limbs, stubs, paws, shoes, or support feet. The outer contour must remain object-like.

Composition:
- Generate a square image.
- Use full-object framing, like a product cutout photographed from far enough away.
- Treat the outer 12% of the canvas on every side as a forbidden transparent margin.
- Show exactly one complete object-character, centered, and scaled to fit entirely inside the central safe area.
- Every part of the object-character must stay inside the safe area, including all tips, ends, caps, handles, straps, corners, edges, raised parts, and protruding details.
- No part of the object may enter the forbidden margin, touch the canvas edge, or extend beyond the canvas.
- Prefer making the complete object smaller over cropping, zooming in, clipping, truncating, or cutting off any part.
- Leave clear transparent empty space around the whole outer silhouette.
- Keep the object upright in a straight vertical orientation whenever possible. Do not rotate the object diagonally or place it at a slanted angle.
- For horizontally long, thin, or wide objects, stand the object upright vertically instead of laying it sideways. Scale it down until the full silhouette fits inside the safe area.
- For long or tall objects such as pens, pencils, markers, toothbrushes, sticks, bottles, tools, or utensils: show the entire length, including both tips/ends/caps, inside the safe area in a straight vertical orientation. Do not crop either end.
- Transparent background only. No floor, wall, shadow, scenery, props, watermark, decorative background, or any text, labels, stickers, logos, symbols, captions, or UI marks.

Face template:
- Add exactly one cohesive kawaii cartoon face made of only three visible generated parts: left eye, right eye, mouth.
- The face must look like a normal recognizable face at a glance, not scattered decorative dots.
- Place the face as one compact group on a clean central front area of the object, below any product wheel, hinge, seam, button, logo, or slot.
- Use one consistent face color palette that strongly contrasts with the object body. For a dark object, use light cream or white face parts with a dark outline; for a light object, use dark brown or black face parts.
- Eyes: two identical vertical oval cartoon eyes, same size, same color, same height, symmetric around the center line. Optional tiny white highlight inside each eye only.
- The area between the eyes and mouth must stay completely clean and empty, with no dot, oval, mark, button, spot, highlight, or facial detail.
- Mouth: one clear simple smiling mouth below the empty center area, shaped like a single smooth U curve or soft smile curve. It must read unmistakably as a mouth.
- Keep the face balanced: eye-to-eye distance about 2-3 eye widths; mouth centered below the eye center line; clear vertical spacing.
- Keep each generated facial part clearly separated for segmentation: eyes and mouth must not touch, overlap, merge, or share outlines.
- Do not add cheeks, blush, eyebrows, eyelashes, freckles, tears, muzzle, snout, whiskers, lips, beard, extra dots, extra ovals, center dots, or extra marks.

Important object-detail rule:
- Existing object details are not facial parts.
- Do not use a mouse wheel, button, seam, hinge, logo, hole, port, slot, label, reflection, or product mark as the mouth.
- Keep such object details in their natural position, but place the new face clearly away from them.
- Never place the mouth on top of a mouse wheel, seam, hinge, button, or any existing product detail.

Visual style:
- Polished soft 3D children's animation style.
- Smooth rounded surfaces, clean colors, gentle lighting, friendly expression.
- Avoid realistic dirt, scratches, harsh reflections, scary details, or busy texture.
""".strip()
