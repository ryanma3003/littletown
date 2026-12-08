//! Accept one choice at a time so an incorrect choice leaves the sequence intact.
pub(crate) fn next<T: PartialEq>(order: &[T], completed: usize, choice: &T) -> Option<usize> {
    (order.get(completed) == Some(choice)).then_some(completed + 1)
}
