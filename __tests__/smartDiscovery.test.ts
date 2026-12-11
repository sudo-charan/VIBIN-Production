import { defaultFilters, filterAndSortActivities, recommendationScore } from '@/lib/exploreFilters';
import type { Activity } from '@/types/activity';
const make = (id:string,title:string,category:string):Activity => ({ id,title,category,description:'Local group activity',location:'Bengaluru',startsAt:'2035-01-02T10:00:00.000Z',endsAt:'2035-01-02T12:00:00.000Z',date:'02 Jan',startTime:'15:30',endTime:'17:30',participantCount:2,maxParticipants:8,hostId:'host',hostName:'Host',status:'published',joinPolicy:'automatic',createdAt:'2035-01-01T10:00:00Z'});
describe('interest discovery',()=>{
 test('matching a selected interest ranks higher',()=>{expect(recommendationScore(make('1','Badminton morning','Sports'),['Badminton'])).toBeGreaterThan(recommendationScore(make('2','Coffee meetup','Food'),['Badminton']));});
 test('For you sorts matched activities first without changing the original data',()=>{const activities=[make('2','Coffee meetup','Food'),make('1','Badminton morning','Sports')];const filters={...defaultFilters('Bengaluru'),sortBy:'For you' as const,interests:['Badminton']};const sorted=filterAndSortActivities(activities,filters,'Bengaluru',Date.parse('2035-01-01T00:00:00Z'));expect(sorted[0].id).toBe('1');expect(activities[0].id).toBe('2');});
 test('does not expose draft activities',()=>{const draft={...make('3','Badminton','Sports'),status:'draft' as const};expect(filterAndSortActivities([draft],{...defaultFilters('Bengaluru'),sortBy:'For you',interests:['Badminton']},'Bengaluru',Date.parse('2035-01-01T00:00:00Z'))).toEqual([]);});
});
