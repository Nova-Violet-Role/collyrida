# LF normalization of the zip-inherited tree

## Goal

Convert every zip-inherited CRLF text file to LF in one standalone commit, proving the only bytes removed are 0x0D.

## Done when

All tracked text files verify LF via encchk; CR-byte census is zero; the normalization commit touches line endings only; focused tests and dist smoke stay green.

## Owner decisions

none

## Decisions

none

## Dead ends

none
