package com.snagzo.core.fit;

/**
 * One measurement compared with the body.
 *
 * @param dim     chest, shoulder, length, sleeve, waist, inseam or thigh
 * @param diffCm  garment minus body (room to move for circumferences, longer or shorter for lengths)
 * @param band    a short key for the result (tight, snug, regular, relaxed, oversized, short, good, long, ...)
 * @param text    what it means on the buyer, in one short sentence
 * @param tone    good, ok or bad
 */
public record FitLine(String dim, double diffCm, String band, String text, String tone) {}
