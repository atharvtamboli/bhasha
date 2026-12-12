import unittest

from engine import Progress, Step, score, teach


class LessonRules(unittest.TestCase):
    def test_every_premature_quiz_is_rejected(self):
        for step in list(Step)[:-1]:
            with self.subTest(step=step), self.assertRaises(ValueError):
                score(Progress(step), "yes", ("yes",))

    def test_no_skips_or_quiz_via_teaching(self):
        for current in Step:
            for requested in Step:
                if current != requested or requested == Step.QUIZ:
                    with self.assertRaises(ValueError):
                        teach(Progress(current), requested)

    def test_misses_retry_and_replay(self):
        state = Progress()
        for step in list(Step)[:-1]:
            state = teach(state, step)
        for answer in ("", "wrong"):
            state = score(state, answer, ("thank you",))
        self.assertEqual(state.misses, 2)
        self.assertFalse(state.mastered)
        state = score(state, " THANK  YOU ", ("thank you",))
        self.assertTrue(state.mastered)
        self.assertEqual(state, score(state, "wrong", ("thank you",)))
