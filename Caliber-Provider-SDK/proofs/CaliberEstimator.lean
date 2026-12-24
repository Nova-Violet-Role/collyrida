module

namespace CaliberEstimator

/-- Message content parts over character sequences. Tool-call id, name,
    and args arrive pre-serialized: `JSON.stringify` itself is outside
    this model, and the suite pins its output length through the real
    serializer. Id and name lengths count as wire characters (RR-04). -/
public inductive Part where
  | text (chars : List Char)
  | imageUrl (url : List Char)
  | toolCall (id name args : List Char)

/-- Messages, mirroring the discriminated union: system, tool, and
    string-user carry character sequences; array-user and assistant
    carry parts. -/
public inductive EMsg where
  | system (content : List Char)
  | userStr (content : List Char)
  | userParts (ps : List Part)
  | assistant (ps : List Part)
  | tool (id content : List Char)

/-- Characters one part counts: text by length, tool calls by
    serialized-argument length, images as zero. -/
public def countPart : Part → Nat
  | .text cs => cs.length
  | .imageUrl _ => 0
  | .toolCall id name args => id.length + name.length + args.length

/-- Characters a part list counts. -/
public def countParts : List Part → Nat
  | [] => 0
  | p :: ps => countPart p + countParts ps

/-- Characters one message counts. -/
public def countMsg : EMsg → Nat
  | .system cs => cs.length
  | .userStr cs => cs.length
  | .userParts ps => countParts ps
  | .assistant ps => countParts ps
  | .tool id content => id.length + content.length

/-- Characters a message list counts. -/
public def countMsgs : List EMsg → Nat
  | [] => 0
  | m :: ms => countMsg m + countMsgs ms

/-- Ceiling division over naturals, divisor positive in every use:
    system prompts and ratios come from lengths and configuration. -/
public def ceilDiv (n d : Nat) : Nat :=
  (n + d - 1) / d

/-- Estimate tokens from counted characters: ceiling of the pooled
    characters over the ratio, plus caller-supplied image tokens.
    The ratio is a natural here; post-calibration fractional ratios
    are observed through the step below, and the suite pins the
    float estimates. -/
public def estimateChars
    (chars ratio sysChars imgTokens : Nat) : Nat :=
  ceilDiv (chars + sysChars) ratio + imgTokens

/-- Non-negative scores as numerator/denominator pairs, second copy
    (the first lives in `CaliberMemory`): the rule of three keeps it
    inline. Comparison by cross-multiplication. -/
public structure Frac where
  num : Nat
  den : Nat

/-- Add two fractions: a/c + b/d = (ad + bc)/cd. -/
public def Frac.add : Frac → Frac → Frac
  | ⟨a, c⟩, ⟨b, d⟩ => ⟨a * d + b * c, c * d⟩

/-- Multiply two fractions: (a/c)(b/d) = ab/cd. -/
public def Frac.mul : Frac → Frac → Frac
  | ⟨a, c⟩, ⟨b, d⟩ => ⟨a * b, c * d⟩

/-- Subtract two fractions, exact when the true result is
    non-negative: here only `1 - alpha` with `alpha ≤ 1`. -/
public def Frac.sub : Frac → Frac → Frac
  | ⟨a, c⟩, ⟨b, d⟩ => ⟨a * d - b * c, c * d⟩

/-- Equality by cross-multiplication: a/c = b/d ↔ ad = bc. -/
public def Frac.eq (x y : Frac) : Bool :=
  decide (x.num * y.den = y.num * x.den)

/-- One exponential-moving-average step: `alpha * observed +
    (1 - alpha) * old`, exactly over fractions. The observed pair
    carries raw counts (characters over text tokens), unnormalized;
    cross-multiplication absorbs that. -/
public def emaStep (alpha observed old : Frac) : Frac :=
  Frac.add (Frac.mul alpha observed)
    (Frac.mul (Frac.sub ⟨1, 1⟩ alpha) old)

/-- A system message counts its characters. -/
public theorem count_system :
    countMsg (.system ['h', 'i']) = 2 := by
  decide

/-- A string-user message counts its characters. -/
public theorem count_user_str :
    countMsg (.userStr (List.replicate 100 'x')) = 100 := by
  decide

/-- An array-user message counts its text parts by length. -/
public theorem count_user_parts_text :
    countMsg (.userParts [.text (List.replicate 100 'x')]) = 100 := by
  decide

/-- An array-user message counts image parts as zero. -/
public theorem count_user_parts_image_zero :
    countMsg (.userParts [.imageUrl ['u']]) = 0 := by
  decide

/-- An assistant message counts text plus tool-call envelope and args:
    hello (5) + id tc1 (3) + name read (4) + args (7) = 19. -/
public theorem count_assistant_mixed :
    countMsg (.assistant [.text ['h', 'e', 'l', 'l', 'o'],
      .toolCall ['t', 'c', '1'] ['r', 'e', 'a', 'd']
        ['{', '"', 'p', '"', ':', '1', '}']]) = 19 := by
  decide

/-- The same message estimates 5 tokens at ratio 4 (ceil 19/4). -/
public theorem estimate_toolcall_envelope :
    estimateChars
      (countMsg (.assistant [.text ['h', 'e', 'l', 'l', 'o'],
        .toolCall ['t', 'c', '1'] ['r', 'e', 'a', 'd']
          ['{', '"', 'p', '"', ':', '1', '}']])) 4 0 0 = 5 := by
  decide

/-- A message list sums every role; tool counts id plus content. -/
public theorem count_list_sums :
    countMsgs [.system ['a', 'b'],
      .userStr ['c'],
      .assistant [.text ['d', 'e']],
      .tool ['t', 'c'] ['f']] = 8 := by
  decide

/-- A tool message counts its toolCallId plus content. -/
public theorem count_tool_id :
    countMsg (.tool ['t', 'c', '1'] ['r', 'e', 's', 'u', 'l', 't']) = 9 := by
  decide

/-- A hundred characters at ratio four estimate twenty-five. -/
public theorem estimate_default :
    estimateChars 100 4 0 0 = 25 := by
  decide

/-- A custom ratio of two halves the divisor. -/
public theorem estimate_custom_ratio :
    estimateChars 100 2 0 0 = 50 := by
  decide

/-- Ten characters at ratio four ceil to three. -/
public theorem estimate_ceils :
    estimateChars 10 4 0 0 = 3 := by
  decide

/-- Empty input estimates zero. -/
public theorem estimate_empty :
    estimateChars 0 4 0 0 = 0 := by
  decide

/-- System characters join the pooled numerator. -/
public theorem estimate_system_extra :
    estimateChars 100 4 100 0 = 50 := by
  decide

/-- Image tokens add past the ceiling. -/
public theorem estimate_image_extra :
    estimateChars 100 4 0 50 = 75 := by
  decide

/-- An EMA half-step from four toward an observed two lands on three. -/
public theorem ema_half_step_to_three :
    Frac.eq (emaStep ⟨1, 2⟩ ⟨400, 200⟩ ⟨4, 1⟩) ⟨3, 1⟩ = true := by
  decide

/-- An EMA half-step from four toward an observed three lands on
    seven halves. -/
public theorem ema_half_step_to_seven_halves :
    Frac.eq (emaStep ⟨1, 2⟩ ⟨600, 200⟩ ⟨4, 1⟩) ⟨7, 2⟩ = true := by
  decide

end CaliberEstimator
