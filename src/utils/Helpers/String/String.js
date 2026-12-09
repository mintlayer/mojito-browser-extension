const shorten = (text, head, tail) =>
  text.length <= head + tail + 1
    ? text
    : `${text.slice(0, head)}…${text.slice(-tail)}`

export { shorten }
