package com.snagzo.core.fit;

/**
 * Where a flaw lands on the buyer's body, for the 3D figure and the words under it.
 *
 * @param part        torso, sleeve-left, sleeve-right, collar, waistband, leg-left or leg-right (left and right are the wearer's)
 * @param zone        the named spot (collar, chest, hem, underarm, back, sleeve, cuff, pocket, seam, knee, ...)
 * @param theta       degrees around the body: 0 the centre front, 90 the wearer's left side, 180 the back, -90 the right side
 * @param h           0 to 1 along the part: hem to shoulder for the torso, cuff to shoulder for a sleeve, ankle to hip for a leg
 * @param cmFromHem   how far above the hem of the piece it sits, when that makes sense
 * @param visibility  hidden, partly or seen, when the piece is worn
 * @param text        one sentence for the buyer
 */
public record FlawOnYou(int index, String part, String zone, double theta, double h, Double cmFromHem,
                        String visibility, String text, String note) {}
