/*
 * Code128 encoder (Code set B) — Label Studio v1.1
 *
 * Original encoder logic written for this project (plain JS, IIFE-free global).
 * The 107 module-bit patterns (codes 0..106, incl. Start B and Stop) are adapted
 * from JsBarcode v3.11.6 (Copyright (c) Johan Lindell, MIT License):
 *   https://github.com/lindell/JsBarcode
 * MIT License: https://opensource.org/licenses/MIT
 *
 * Encoding rules follow the Code 128 specification (ISO/IEC 15417):
 *   - Start Code B (104), one symbol per printable ASCII character (0x20..0x7E),
 *     weighted modulo-103 checksum, Stop symbol (106) + final 2-module bar.
 *   - Characters outside printable ASCII are reported as invalid instead of throwing.
 *
 * Public API:
 *   code128.encode(text) -> {
 *     valid: boolean,
 *     bits: string,          // module bits; '1' = black bar, '0' = white space
 *     moduleCount: number,
 *     codewords: number[],   // start, data, checksum, stop
 *     readable: string,      // human-readable content (valid only)
 *     error: string          // present when valid === false
 *   }
 */
(function (global) {
  'use strict';

  // 11-bit symbol patterns for codes 0..105; index 106 is the 13-bit stop pattern.
  var BARS = [  "11011001100", "11001101100", "11001100110", "10010011000", "10010001100", "10001001100",
  "10011001000", "10011000100", "10001100100", "11001001000", "11001000100", "11000100100",
  "10110011100", "10011011100", "10011001110", "10111001100", "10011101100", "10011100110",
  "11001110010", "11001011100", "11001001110", "11011100100", "11001110100", "11101101110",
  "11101001100", "11100101100", "11100100110", "11101100100", "11100110100", "11100110010",
  "11011011000", "11011000110", "11000110110", "10100011000", "10001011000", "10001000110",
  "10110001000", "10001101000", "10001100010", "11010001000", "11000101000", "11000100010",
  "10110111000", "10110001110", "10001101110", "10111011000", "10111000110", "10001110110",
  "11101110110", "11010001110", "11000101110", "11011101000", "11011100010", "11011101110",
  "11101011000", "11101000110", "11100010110", "11101101000", "11101100010", "11100011010",
  "11101111010", "11001000010", "11110001010", "10100110000", "10100001100", "10010110000",
  "10010000110", "10000101100", "10000100110", "10110010000", "10110000100", "10011010000",
  "10011000010", "10000110100", "10000110010", "11000010010", "11001010000", "11110111010",
  "11000010100", "10001111010", "10100111100", "10010111100", "10010011110", "10111100100",
  "10011110100", "10011110010", "11110100100", "11110010100", "11110010010", "11011011110",
  "11011110110", "11110110110", "10101111000", "10100011110", "10001011110", "10111101000",
  "10111100010", "11110101000", "11110100010", "10111011110", "10111101110", "11101011110",
  "11110101110", "11010000100", "11010010000", "11010011100", "1100011101011"
];

  var START_B = 104;
  var STOP = 106;
  var MODULO = 103;

  function codeForChar(ch) {
    var code = ch.charCodeAt(0) - 32;
    if (code < 0 || code > 94) return -1; // Code B covers 0x20..0x7E
    return code;
  }

  function encode(text) {
    var str = String(text == null ? '' : text);
    if (!str) {
      return { valid: false, bits: '', moduleCount: 0, codewords: [], readable: '',
               error: 'Content is empty.' };
    }
    var codes = [];
    for (var i = 0; i < str.length; i++) {
      var c = codeForChar(str.charAt(i));
      if (c < 0) {
        return { valid: false, bits: '', moduleCount: 0, codewords: [], readable: '',
                 error: 'Unsupported character: "' + str.charAt(i) + '" (Code 128 B encodes printable ASCII only).' };
      }
      codes.push(c);
    }

    var codewords = [START_B];
    var checksum = START_B;
    for (var j = 0; j < codes.length; j++) {
      codewords.push(codes[j]);
      checksum += (j + 1) * codes[j];
    }
    var check = checksum % MODULO;
    codewords.push(check);
    codewords.push(STOP);

    var bits = '';
    codewords.forEach(function (code) { bits += BARS[code]; });

    return {
      valid: true,
      bits: bits,
      moduleCount: bits.length,
      codewords: codewords,
      readable: str,
      error: ''
    };
  }

  global.code128 = { encode: encode, BARS: BARS };
})(typeof window !== 'undefined' ? window : this);
