import test from "node:test";
import assert from "node:assert/strict";
import { toIndianMobileDigits } from "@/features/auth/register-entry";

test("a stored mobile is reduced to the 10 digits the signup form expects", () => {
  assert.equal(toIndianMobileDigits("+91 98765 43210"), "9876543210");
  assert.equal(toIndianMobileDigits("919876543210"), "9876543210");
  assert.equal(toIndianMobileDigits("09876543210"), "9876543210");
  assert.equal(toIndianMobileDigits("9876543210"), "9876543210");
});

test("a missing mobile pre-fills nothing", () => {
  assert.equal(toIndianMobileDigits(null), "");
  assert.equal(toIndianMobileDigits(undefined), "");
  assert.equal(toIndianMobileDigits(""), "");
});

test("a number that cannot be reduced is passed on so the form reports it", () => {
  assert.equal(toIndianMobileDigits(" 12345 "), "12345");
});
