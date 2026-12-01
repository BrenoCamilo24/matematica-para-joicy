// @vitest-environment jsdom
import { afterEach, expect, it } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import type { Row } from '../db'
import { QuestionEditor } from './Questions'
import { questionPdfHref } from './model'

const topic: Row = {id:'topic-01',kind:'topic',day:1,title:'Conteúdo 1'}
const question: Row = {id:'q:topic-01:v1:2',kind:'question',topicId:topic.id,number:2,version:'v1'}
const attempt: Row = {id:'attempt-1',kind:'attempt',topicId:topic.id,questionId:question.id,version:'v1',at:'2026-12-01T12:00:00Z',result:'wrong',resolved:true,sequence:1}
const base=[topic,question,attempt]

afterEach(cleanup)

it('o link usa a página recém-digitada e mantém o contexto da questão entre materiais',()=>{
  render(<QuestionEditor topic={topic} question={question} rows={base} exam={false}/>)
  fireEvent.click(screen.getByRole('button',{name:'Histórico (1)'}))
  fireEvent.change(screen.getByLabelText('Página da questão no PDF'),{target:{value:'2'}})
  const pdf=screen.getByRole('link',{name:'Questões em PDF'}).getAttribute('href')
  expect(pdf).toBe('#/pdf/topic-01/questions?question=q%3Atopic-01%3Av1%3A2&page=2')
  expect(screen.getByRole('link',{name:'Gabarito'}).getAttribute('href')).toBe(questionPdfHref(topic.id,question.id,'answers'))
})

it('reencontra o rascunho iniciado antes da resolução e conserva o vínculo específico das tentativas',()=>{
  const sheet:Row={id:'sheet',kind:'sketch',topicId:topic.id,questionId:question.id,attemptId:''}
  const {rerender}=render(<QuestionEditor topic={topic} question={question} rows={[...base,sheet]} exam={false}/>)
  const sheetLink=()=>screen.getByRole('link',{name:/^Rascunho$/}).getAttribute('href')!
  expect(new URLSearchParams(sheetLink().split('?')[1]).get('question')).toBe(question.id)
  expect(new URLSearchParams(sheetLink().split('?')[1]).has('attempt')).toBe(false)
  fireEvent.click(screen.getByRole('button',{name:'Histórico (1)'}))
  expect(screen.getByRole('link',{name:'Rascunhos desta tentativa (0)'}).getAttribute('href')).toContain('attempt=attempt-1')
  const note:Row={id:'note',kind:'note',questionId:question.id,topicId:topic.id,attemptId:attempt.id}
  rerender(<QuestionEditor topic={topic} question={question} rows={[...base,sheet,note,{...sheet,id:'sheet2',attemptId:attempt.id}]} exam={false}/>)
  expect(sheetLink()).toContain('attempt=attempt-1')
  expect(screen.getByRole('link',{name:'Notas desta tentativa (1)'}).getAttribute('href')).toContain('attempt=attempt-1')
})

it('respeita a preferência de calculadora do modo prova no próprio painel',()=>{
  const {rerender}=render(<QuestionEditor topic={topic} question={question} rows={base} exam/>)
  expect(screen.queryByRole('link',{name:'Calculadora'})).toBeNull()
  expect(screen.queryByRole('link',{name:'Gabarito'})).toBeNull()
  rerender(<QuestionEditor topic={topic} question={question} rows={[...base,{id:'settings',kind:'settings',examCalculator:true}]} exam/>)
  expect(screen.getByRole('link',{name:'Calculadora'}).getAttribute('href')).toContain('attempt=attempt-1')
})
